import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { T } from '@/components/ui';
import { f1 } from '@/lib/format';
import { Space, useColors } from '@/lib/theme';

// Charts drawn with plain views, so they ship in an over-the-air update (a chart package would need a
// new TestFlight build). Tap any of them to read exact numbers.

function useWidth() {
  const [w, setW] = useState(0);
  return [w, (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width))] as const;
}

// Round gridline steps: about n of them up to max.
function ticks(min: number, max: number, n = 4): number[] {
  const raw = (max - min) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((x) => x * mag).find((x) => x >= raw) ?? raw;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(v);
  return out;
}

const Axis = ({ children, style }: { children: ReactNode; style?: object }) => (
  <T muted numberOfLines={1} style={[{ fontSize: 10.5, lineHeight: 14, fontVariant: ['tabular-nums'] }, style]}>
    {children}
  </T>
);

export function Key({ items }: { items: { color?: string; label: string; line?: boolean }[] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={i.line ? { width: 14, height: 2.5, backgroundColor: i.color ?? c.text } : { width: 10, height: 10, borderRadius: 3, backgroundColor: i.color ?? c.text }} />
          <T kind="small" muted style={{ fontSize: 12 }}>
            {i.label}
          </T>
        </View>
      ))}
    </View>
  );
}

// A player's weeks: a bar for the points, a line across it for ESPN's projection.
export type WeekBar = { week: number; pts: number | null; proj: number | null; note?: string };
export function WeekBars({ data, selected, onSelect }: { data: WeekBar[]; selected: number | null; onSelect: (week: number) => void }) {
  const c = useColors();
  const H = 160;
  const max = Math.max(10, ...data.map((d) => Math.max(d.pts ?? 0, d.proj ?? 0))) * 1.05;
  const y = (v: number) => (Math.max(0, v) / max) * H;
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 24, height: H }}>
        {ticks(0, max).map((t) => (
          <Axis key={t} style={{ position: 'absolute', left: 0, bottom: y(t) - 7 }}>
            {t}
          </Axis>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <View style={[StyleSheet.absoluteFill, { height: H }]}>
          {ticks(0, max).map((t) => (
            <View key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: y(t), height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {data.map((d) => {
            const on = d.week === selected;
            const over = d.pts != null && d.proj != null && d.pts > d.proj;
            return (
              <Pressable
                key={d.week}
                accessibilityRole="button"
                accessibilityLabel={`Week ${d.week}: ${d.pts != null ? `${f1(d.pts)} points, projected ${f1(d.proj ?? 0)}` : (d.note ?? 'no game')}`}
                onPress={() => onSelect(d.week)}
                style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ height: H, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', backgroundColor: on ? c.row : 'transparent', borderTopLeftRadius: 5, borderTopRightRadius: 5 }}>
                  {d.pts != null ? (
                    <View style={{ width: '62%', maxWidth: 24, height: Math.max(2, y(d.pts)), backgroundColor: over ? c.up : c.down, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                  ) : null}
                  {d.proj ? (
                    <View style={{ position: 'absolute', bottom: y(d.proj) - 2, width: '92%', maxWidth: 32, height: 4.5, backgroundColor: c.text, borderWidth: 1, borderColor: c.surface }} />
                  ) : null}
                </View>
                <T style={{ fontSize: 10.5, lineHeight: 16, marginTop: 3, fontWeight: on ? '700' : '400' }} muted={!on}>
                  {d.week}
                </T>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const NAMES = 50; // room for names at the right end

// One line per team over the weeks. The highlighted one is in color, the rest are gray.
export function Lines({ weeks, series, selected, onSelect }: { weeks: number[]; series: { id: number; name: string; values: number[]; color?: string }[]; selected: number; onSelect: (i: number) => void }) {
  const c = useColors();
  const [w, onLayout] = useWidth();
  const H = 200;
  const all = series.flatMap((s) => s.values);
  const [lo, hi] = [Math.min(0, ...all), Math.max(0, ...all)];
  const pad = (hi - lo) * 0.05 || 1;
  const [min, max] = [lo - pad, hi + pad];
  const n = weeks.length;
  const x = (i: number) => (n > 1 ? 8 + (i / (n - 1)) * (w - 16 - NAMES) : w / 2);
  const y = (v: number) => H - ((v - min) / (max - min)) * H;
  // The highlighted line goes on top.
  // Names at the ends: the highlighted team, the top two and last place, where they fit.
  const end = (s: (typeof series)[number]) => s.values[n - 1] ?? 0;
  const byEnd = [...series].sort((a, b) => end(b) - end(a));
  const named: typeof series = [];
  for (const s of [...series.filter((q) => q.color), byEnd[0], byEnd[1], byEnd[byEnd.length - 1]])
    if (s && named.every((q) => Math.abs(y(end(q)) - y(end(s))) >= 14)) named.push(s);
  const order = [...series].sort((a, b) => Number(!!a.color) - Number(!!b.color));
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 36, height: H }}>
        {ticks(min, max).map((t) => (
          <Axis key={t} style={{ position: 'absolute', left: 0, top: y(t) - 7 }}>
            {t > 0 ? `+${t}` : t < 0 ? `−${-t}` : '0'}
          </Axis>
        ))}
      </View>
      <View style={{ flex: 1 }} onLayout={onLayout}>
        <View style={{ height: H }}>
          {ticks(min, max).map((t) => (
            <View key={t} style={{ position: 'absolute', left: 0, right: 0, top: y(t), height: t === 0 ? 1.5 : StyleSheet.hairlineWidth, backgroundColor: t === 0 ? c.muted : c.line }} />
          ))}
          {w > 0 ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: x(selected), width: 1, backgroundColor: c.muted }} /> : null}
          {w > 0
            ? order.map((s) => {
                const thick = s.color ? 3 : 1.5;
                const col = s.color ?? c.muted;
                return (
                  <View key={s.id} style={[StyleSheet.absoluteFill, { opacity: s.color ? 1 : 0.38 }]}>
                    {s.values.slice(1).map((v, i) => {
                      const [x1, y1, x2, y2] = [x(i), y(s.values[i]), x(i + 1), y(v)];
                      const len = Math.hypot(x2 - x1, y2 - y1);
                      return (
                        <View
                          key={i}
                          style={{
                            position: 'absolute',
                            left: (x1 + x2) / 2 - (len + thick) / 2,
                            top: (y1 + y2) / 2 - thick / 2,
                            width: len + thick,
                            height: thick,
                            borderRadius: thick / 2,
                            backgroundColor: col,
                            transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
                          }}
                        />
                      );
                    })}
                    {s.color && s.values[selected] != null ? (
                      <View style={{ position: 'absolute', left: x(selected) - 7, top: y(s.values[selected]) - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: col, borderWidth: 2, borderColor: c.surface }} />
                    ) : null}
                  </View>
                );
              })
            : null}
          {w > 0
            ? named.map((s) => (
                <T key={s.id} numberOfLines={1} muted={!s.color} style={{ position: 'absolute', left: x(n - 1) + 10, width: NAMES, top: y(end(s)) - 8, fontSize: 11, lineHeight: 16, fontWeight: s.color ? '700' : '600' }}>
                  {s.name}
                </T>
              ))
            : null}
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', right: NAMES }]}>
            {weeks.map((wk, i) => (
              <Pressable key={wk} accessibilityRole="button" accessibilityLabel={`Week ${wk}`} onPress={() => onSelect(i)} style={{ flex: 1 }} />
            ))}
          </View>
        </View>
        <View style={{ height: 18 }}>
          {w > 0
            ? weeks.map((wk, i) => (
                <T key={wk} muted={i !== selected} style={{ position: 'absolute', left: x(i) - 12, width: 24, textAlign: 'center', top: 3, fontSize: 10.5, lineHeight: 14, fontWeight: i === selected ? '700' : '400' }}>
                  {wk}
                </T>
              ))
            : null}
        </View>
      </View>
    </View>
  );
}

// Bars left and right of zero.
export function DivergeBar({ value, max, color }: { value: number; max: number; color?: string }) {
  const c = useColors();
  const pct = `${Math.min(100, (Math.abs(value) / (max || 1)) * 100)}%` as const;
  const bar = { height: 14, width: pct, backgroundColor: color ?? (value >= 0 ? c.up : c.down) };
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', height: 22 }}>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>{value < 0 ? <View style={[bar, { borderTopLeftRadius: 4, borderBottomLeftRadius: 4 }]} /> : null}</View>
      <View style={{ width: 1.5, height: 22, backgroundColor: c.muted }} />
      <View style={{ flex: 1 }}>{value > 0 ? <View style={[bar, { borderTopRightRadius: 4, borderBottomRightRadius: 4 }]} /> : null}</View>
    </View>
  );
}

// A bar that fills from the left, with an optional marker (a league average).
export function FillBar({ value, max, color, mark, thin }: { value: number; max: number; color: string; mark?: number; thin?: boolean }) {
  const c = useColors();
  const at = (v: number) => `${Math.max(0, Math.min(100, (v / (max || 1)) * 100))}%` as const;
  return (
    <View style={{ flex: 1, height: thin ? 8 : 22, justifyContent: 'center' }}>
      <View style={{ height: thin ? 8 : 14, width: at(value), backgroundColor: color, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
      {mark != null ? <View style={{ position: 'absolute', left: at(mark), marginLeft: -2, width: 4.5, height: 22, backgroundColor: c.text, borderWidth: 1, borderColor: c.surface }} /> : null}
    </View>
  );
}

// Lowest to highest, with a dot on the average.
export function RangeBar({ low, high, mid, min, max, color }: { low: number; high: number; mid: number; min: number; max: number; color: string }) {
  const c = useColors();
  const at = (v: number) => ((v - min) / (max - min || 1)) * 100;
  return (
    <View style={{ flex: 1, height: 22, justifyContent: 'center', marginHorizontal: 7 }}>
      <View style={{ position: 'absolute', left: `${at(low)}%`, width: `${at(high) - at(low)}%`, height: 6, borderRadius: 3, backgroundColor: color, opacity: 0.4 }} />
      <View style={{ position: 'absolute', left: `${at(mid)}%`, marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: color, borderWidth: 2, borderColor: c.surface }} />
    </View>
  );
}

// Parts of a whole, with a gap between them.
export function StackBar({ parts, height = 16 }: { parts: { value: number; color: string }[]; height?: number }) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 2, height, borderRadius: 4, overflow: 'hidden' }}>
      {shown.map((p, i) => (
        <View key={i} style={{ flex: p.value, backgroundColor: p.color }} />
      ))}
    </View>
  );
}

// Projected points a game across, actual up. Above the diagonal beat the projection. A tap picks the
// nearest dot.
export type Dot = { id: number; x: number; y: number };
export function Scatter({ dots, selected, onSelect }: { dots: Dot[]; selected: number | null; onSelect: (id: number) => void }) {
  const c = useColors();
  const [w, onLayout] = useWidth();
  const H = 270;
  const max = Math.max(10, ...dots.flatMap((d) => [d.x, d.y])) * 1.06;
  const px = (v: number) => (v / max) * w;
  const py = (v: number) => H - (Math.max(0, v) / max) * H;
  const diag = Math.hypot(w, H);
  const nearest = (lx: number, ly: number) => {
    let best: Dot | null = null;
    let far = 44;
    for (const d of dots) {
      const dist = Math.hypot(px(d.x) - lx, py(d.y) - ly);
      if (dist < far) [best, far] = [d, dist];
    }
    if (best) onSelect(best.id);
  };
  const sorted = [...dots].sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
  return (
    <View style={{ gap: 4 }}>
      <Axis>Points a game</Axis>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 24, height: H }}>
          {ticks(0, max).map((t) => (
            <Axis key={t} style={{ position: 'absolute', left: 0, top: py(t) - 7 }}>
              {t}
            </Axis>
          ))}
        </View>
        <View style={{ flex: 1 }} onLayout={onLayout}>
          <Pressable
            accessibilityLabel="Projected against actual points. The list below has the same players."
            onPress={(e) => {
              // iPhones report where the tap landed as locationX/Y, browsers as offsetX/Y.
              const n = e.nativeEvent as typeof e.nativeEvent & { offsetX?: number; offsetY?: number };
              nearest(n.locationX ?? n.offsetX, n.locationY ?? n.offsetY);
            }}
            style={{ height: H, overflow: 'hidden' }}>
            {/* Nothing inside takes the touch, so its position is always measured from the plot. */}
            <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
              {ticks(0, max).map((t) => (
                <View key={t} style={{ position: 'absolute', left: 0, right: 0, top: py(t), height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
              ))}
              {w > 0 ? (
                <>
                  <View style={{ position: 'absolute', left: w / 2 - diag / 2, top: H / 2 - 0.75, width: diag, height: 1.5, backgroundColor: c.muted, transform: [{ rotate: `${-Math.atan2(H, w)}rad` }] }} />
                  {sorted.map((d) => {
                    const on = d.id === selected;
                    const r = on ? 8 : 5;
                    return (
                      <View
                        key={d.id}
                        style={{ position: 'absolute', left: px(d.x) - r, top: py(d.y) - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: on ? c.text : d.y > d.x ? c.up : c.down, borderWidth: on ? 2 : 1, borderColor: c.surface }}
                      />
                    );
                  })}
                </>
              ) : null}
            </View>
          </Pressable>
          <View style={{ height: 16 }}>
            {w > 0
              ? ticks(0, max).map((t) => (
                  <Axis key={t} style={{ position: 'absolute', left: px(t) - (t ? 10 : 0), width: 20, textAlign: t ? 'center' : 'left', top: 3 }}>
                    {t}
                  </Axis>
                ))
              : null}
          </View>
        </View>
      </View>
      <Axis style={{ textAlign: 'right' }}>Projected a game</Axis>
    </View>
  );
}

// A row of a chart: a label on the left, the marks, a number on the right.
export function ChartRow({ label, value, sub, on, onPress, children, labelWidth = 74, valueWidth = 48 }: { label: string; value: string; sub?: string; on?: boolean; onPress?: () => void; children: ReactNode; labelWidth?: number; valueWidth?: number }) {
  const c = useColors();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 36, marginHorizontal: -Space.sm, paddingHorizontal: Space.sm, borderRadius: 8, backgroundColor: on ? c.row : 'transparent' }}>
      <T numberOfLines={1} style={{ width: labelWidth, fontSize: 14, fontWeight: on ? '700' : '500' }}>
        {label}
      </T>
      {children}
      <View style={{ width: valueWidth, alignItems: 'flex-end' }}>
        <T style={{ fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</T>
        {sub ? (
          <T muted style={{ fontSize: 10.5, lineHeight: 13, fontVariant: ['tabular-nums'] }}>
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}
