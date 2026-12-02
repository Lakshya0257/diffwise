import { InvalidUrlError } from "utils";

const TRACKING_PARAMS = /^(utm_[a-z]+|gclid|fbclid|mc_cid|mc_eid|msclkid|ref_src|_hsenc|_hsmi|yclid)$/i;
const MAX_URL_LENGTH = 2048;

export const normalizeUrl = (input: string): URL => {
  if (input.length > MAX_URL_LENGTH) throw new InvalidUrlError("URL is too long");
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new InvalidUrlError("URL is not valid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidUrlError("Only http and https URLs are supported");
  }
  if (url.username || url.password) throw new InvalidUrlError("URLs with credentials are not supported");
  url.hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  url.hash = "";
  const kept = [...url.searchParams.entries()]
    .filter(([name]) => !TRACKING_PARAMS.test(name))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  url.search = "";
  for (const [name, value] of kept) url.searchParams.append(name, value);
  return url;
};
