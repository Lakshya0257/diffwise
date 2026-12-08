import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { BlockedDestinationError } from "utils";

const ALWAYS_BLOCKED_RANGES = new Set(["linkLocal", "unspecified", "broadcast", "multicast", "reserved"]);

const parseAddress = (address: string): ipaddr.IPv4 | ipaddr.IPv6 | null => {
  if (!ipaddr.isValid(address)) return null;
  const parsed = ipaddr.parse(address);
  if (parsed.kind() === "ipv6" && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) return (parsed as ipaddr.IPv6).toIPv4Address();
  return parsed;
};

export const isPublicAddress = (address: string): boolean => parseAddress(address)?.range() === "unicast";

export const isAllowedAddress = (address: string, allowPrivate: boolean): boolean => {
  const parsed = parseAddress(address);
  if (!parsed) return false;
  const range = parsed.range();
  if (range === "unicast") return true;
  return allowPrivate && !ALWAYS_BLOCKED_RANGES.has(range);
};

const stripBrackets = (hostname: string): string => hostname.replace(/^\[|\]$/g, "");

export const createGuardedLookup = (allowPrivate: boolean): LookupFunction => (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "", 0);
      return;
    }
    const allowed = (addresses as LookupAddress[]).filter((entry) => isAllowedAddress(entry.address, allowPrivate));
    const first = allowed[0];
    if (!first) {
      callback(new BlockedDestinationError(hostname), "", 0);
      return;
    }
    if (options.all) {
      (callback as unknown as (err: null, list: LookupAddress[]) => void)(null, allowed);
      return;
    }
    callback(null, first.address, first.family);
  });
};

export const assertIpLiteralAllowed = (hostname: string, allowPrivate: boolean): void => {
  const bare = stripBrackets(hostname);
  if (isIP(bare) && !isAllowedAddress(bare, allowPrivate)) {
    throw new BlockedDestinationError(hostname);
  }
};

export const assertPublicHost = async (hostname: string, allowPrivate: boolean): Promise<void> => {
  const bare = stripBrackets(hostname);
  if (isIP(bare)) {
    assertIpLiteralAllowed(bare, allowPrivate);
    return;
  }
  const addresses = await new Promise<LookupAddress[]>((resolve, reject) =>
    dnsLookup(bare, { all: true }, (error, result) => (error ? reject(error) : resolve(result))),
  ).catch(() => {
    throw new BlockedDestinationError(hostname);
  });
  if (addresses.length === 0 || addresses.some((entry) => !isAllowedAddress(entry.address, allowPrivate))) {
    throw new BlockedDestinationError(hostname);
  }
};
