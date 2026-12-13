import type { MapData } from "@/lib/types-map";
import { C } from "./util";

const DOT: Record<string, number> = { H: 14, M: 9, L: 5 };

/** Where competitors are concentrated, by industry (dot size = H/M/L). */
export function Heatmap({ map }: { map: MapData }) {
  const industries = [...new Set(map.heat.map((h) => h.industry))];
  const comps = [...new Set(map.heat.map((h) => h.competitor))];
  return (
    <div>
            <div className="overflow-x-auto rounded-[12px] border border-line scroll-thin">
        <table className="w-full min-w-[560px] text-[12px]">
          <thead>
            <tr className="border-b border-line">
              <th className="eyebrow px-3 py-2 text-left">Vendor</th>
              {industries.map((i) => (
                <th key={i} className="eyebrow px-1.5 py-2 text-center">
                  {i}
                </th>
              ))}
              <th className="eyebrow px-3 py-2 text-left">Geography</th>
            </tr>
          </thead>
          <tbody>
            {comps.map((c) => {
              const cells = map.heat.filter((h) => h.competitor === c);
              return (
                <tr key={c} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-[600]">{c}</td>
                  {industries.map((i) => {
                    const h = cells.find((x) => x.industry === i);
                    return (
                      <td key={i} className="px-1.5 py-2 text-center">
                        {h ? (
                          <span
                            className="inline-block rounded-full align-middle"
                            style={{ width: DOT[h.level], height: DOT[h.level], background: C.heat, opacity: h.level === "L" ? 0.55 : 1 }}
                            title={`${c} · ${i}: ${h.level}${h.logo_count != null ? ` · ${h.logo_count} published logos` : ""}`}
                          />
                        ) : (
                          <span className="text-fg-3" aria-label="none published">
                            ·
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-fg-2">{cells.find((x) => x.region)?.region ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

