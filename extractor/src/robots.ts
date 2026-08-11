/**
 * A small, dependency-free robots.txt parser. Enough for the extractor's needs:
 * group directives by User-agent, pick the group matching our UA (else `*`),
 * and decide allow/disallow for a path with longest-match + allow-wins-ties,
 * supporting `*` wildcards and `$` end-anchors in paths.
 */

export interface RobotsRules {
  rules: { allow: boolean; path: string }[];
}

interface Group {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

export function parseRobots(content: string, userAgent: string): RobotsRules {
  const uaLower = userAgent.toLowerCase();
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue; // malformed line - skip
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (field === "user-agent") {
      // Consecutive User-agent lines share one group.
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === "allow" || field === "disallow") {
      if (!current) {
        // Rules before any User-agent: treat as a `*` group.
        current = { agents: ["*"], rules: [] };
        groups.push(current);
      }
      current.rules.push({ allow: field === "allow", path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false; // sitemap, crawl-delay, etc.
    }
  }

  // A specific UA group wins over the `*` group.
  const specific = groups.find((g) =>
    g.agents.some((a) => a !== "*" && uaLower.includes(a)),
  );
  const star = groups.find((g) => g.agents.includes("*"));
  const chosen = specific ?? star;
  return { rules: chosen ? chosen.rules : [] };
}

function escapeRegex(s: string): string {
  return s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function matchPath(pattern: string, path: string): boolean {
  const anchoredEnd = pattern.endsWith("$");
  const body = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const re =
    "^" + body.split("*").map(escapeRegex).join(".*") + (anchoredEnd ? "$" : "");
  return new RegExp(re).test(path);
}

export function isAllowed(parsed: RobotsRules, pathname: string): boolean {
  let best: { allow: boolean; len: number } | null = null;
  for (const r of parsed.rules) {
    // An empty Disallow means "allow everything" - it imposes no constraint,
    // so it never wins the longest-match. An empty Allow is likewise a no-op.
    if (r.path === "") continue;
    if (!matchPath(r.path, pathname)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.allow)) {
      best = { allow: r.allow, len };
    }
  }
  return best ? best.allow : true;
}
