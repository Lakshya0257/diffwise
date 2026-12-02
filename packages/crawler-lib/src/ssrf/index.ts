import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { BlockedDestinationError } from "utils";

export const isPublicAddress = (address: string): boolean => {
  if (!ipaddr.isValid(address)) return false;
  let parsed = ipaddr.parse(address);
  if (parsed.kind() === "ipv6") {
    const v6 = parsed as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) parsed = v6.toIPv4Address();
  }
  return parsed.range() === "unicast";
};

const stripBrackets = (hostname: string): string => hostname.replace(/^\[|\]$/g, "");

export const createGuardedLookup = (allowPrivate: boolean): LookupFunction => (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "", 0);
      return;
    }
    const allowed = (addresses as LookupAddress[]).filter((entry) => allowPrivate || isPublicAddress(entry.address));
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
  if (!allowPrivate && isIP(bare) && !isPublicAddress(bare)) {
    throw new BlockedDestinationError(hostname);
  }
};

export const assertPublicHost = async (hostname: string, allowPrivate: boolean): Promise<void> => {
  if (allowPrivate) return;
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
  if (addresses.length === 0 || addresses.some((entry) => !isPublicAddress(entry.address))) {
    throw new BlockedDestinationError(hostname);
  }
};
