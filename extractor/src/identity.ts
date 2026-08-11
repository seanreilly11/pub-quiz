// Determine the venue a page represents, so extraction can be scoped to THIS
// venue's own quiz. On a group/multi-venue site (Davy's, Mother Kelly's) or a
// branch page that surfaces a sibling's events (Craft Beer Co Covent Garden
// listing The Clement Attlee's quiz), the page name is what tells the model
// which quiz is "ours" and which belongs to another branch.

function clean(s: string): string | null {
  const out = s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&rsquo;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return out || null;
}

const LOCAL_TYPES =
  /Restaurant|FoodEstablishment|LocalBusiness|BarOrPub|Pub|Brewery|NightClub|Organization/i;

export function extractPageVenue(html: string): string | null {
  // 1. og:site_name / og:title - usually the clean venue name.
  const og =
    html.match(
      /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i,
    ) ||
    html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
    );
  if (og) return clean(og[1]);

  // 2. schema.org name on a local-business-ish node.
  const blocks = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const m of blocks) {
    try {
      const json = JSON.parse(m[1]);
      const nodes = Array.isArray(json) ? json : (json["@graph"] ?? [json]);
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        const type = String(node["@type"] ?? "");
        if (node.name && LOCAL_TYPES.test(type)) return clean(String(node.name));
      }
    } catch {
      /* not JSON */
    }
  }

  // 3. <title>, trimmed at the first separator ("The Fox | Book now" -> "The Fox").
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (title) return clean(title[1].split(/[|–—·\-]/)[0]);

  // 4. first <h1>.
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) return clean(h1[1]);

  return null;
}
