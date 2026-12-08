import { describe, expect, it } from "vitest";
import { extractBlocks, maskVolatileTokens } from "../src";

const PAGE = `<html><head><title>Acme Pricing</title><script>var t = 1;</script></head><body>
<nav><a href="/">Home</a></nav>
<div class="css-1x9z2k pricing"><h2>Pro</h2><div class="price">$49<span>/mo</span></div>
<ul class="features"><li>10 seats</li><li>SSO</li></ul></div>
<div id="cookie-banner">We use cookies</div>
<p hidden>secret</p>
<footer>Copyright</footer></body></html>`;

describe("extractBlocks", () => {
  it("keeps content blocks and drops chrome, scripts and hidden nodes", () => {
    const texts = extractBlocks(PAGE).map((block) => block.text);
    expect(texts).toEqual(["Acme Pricing", "Pro", "$49/mo", "10 seats", "SSO"]);
  });

  it("builds stable keys without hashed class names", () => {
    const price = extractBlocks(PAGE).find((block) => block.text === "$49/mo");
    expect(price?.key).toBe("body>div.pricing>div.price");
    expect(price?.heading).toBe("Pro");
  });

  it("produces the same hash when only volatile tokens differ", () => {
    const a = extractBlocks("<body><p>Updated 5 minutes ago</p></body>")[0];
    const b = extractBlocks("<body><p>Updated 2 hours ago</p></body>")[0];
    expect(a?.hash).toBe(b?.hash);
  });

  it("carries the full heading path", () => {
    const blocks = extractBlocks("<body><h2>Pricing</h2><h3>Pro</h3><p>$49</p><h3>Team</h3><p>$99</p><h2>FAQ</h2><p>Question</p></body>");
    expect(blocks.map((block) => block.heading)).toEqual([null, "Pricing", "Pricing › Pro", "Pricing", "Pricing › Team", null, "FAQ"]);
  });

  it("respects the block limit", () => {
    const html = `<body>${Array.from({ length: 50 }, (_, i) => `<p>row ${i}</p>`).join("")}</body>`;
    expect(extractBlocks(html, { maxBlocks: 10 })).toHaveLength(10);
  });
});

describe("maskVolatileTokens", () => {
  it("masks relative times, clock times, uuids and long tokens", () => {
    const masked = maskVolatileTokens(
      "posted 3 days ago at 10:42 PM id 123e4567-e89b-12d3-a456-426614174000 csrf abcdefghijklmnopqrstuvwxyz0123456789",
    );
    expect(masked).toBe("posted {ago} at {time} id {uuid} csrf {token}");
  });

  it("keeps prices and dates intact", () => {
    expect(maskVolatileTokens("$49 on Dec 12, 2026")).toBe("$49 on Dec 12, 2026");
  });
});
