import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Avatar, Button, Card, Chips, Divider, Empty, Heading, Kicker, Loading, Note, Page, Segments, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { bankAdd, bankList, bankRemove, type BankEntry, type BankKind } from '@/lib/supabase';
import { Radius, Space, useColors } from '@/lib/theme';

// The league bank: dues, pick'em pots and payouts, tracked only. No money moves through the app;
// people pay by Venmo or Cash App and anyone with the league passcode records it here. Every entry
// shows who recorded it, and removed entries stay in the history.

const ACTIVE = ['josh', 'brett', 'kyle', 'brandon', 'keith', 'brad', 'reis', 'noah', 'tyler', 'cody'];
const money = (n: number) => `$${n.toFixed(Number.isInteger(n) ? 0 : 2)}`;
const dollars = (s?: string) => Number(/\$\s*([\d,.]+)/.exec(s ?? '')?.[1]?.replace(/,/g, '') ?? 0);

const KINDS: { key: BankKind; label: string; verb: string }[] = [
  { key: 'payment', label: 'Paid in', verb: 'paid in' },
  { key: 'charge', label: 'Owes', verb: 'owes' },
  { key: 'payout', label: 'Won', verb: 'won' },
  { key: 'paid_out', label: 'Paid out', verb: 'was paid' },
];

type Line = { id: string; owes: number; owed: number; paidIn: number; won: number };

function balances(entries: BankEntry[]): Map<string, Line> {
  const out = new Map(ACTIVE.map((id) => [id, { id, owes: 0, owed: 0, paidIn: 0, won: 0 }]));
  for (const e of entries) {
    if (e.removed_at) continue;
    const l = out.get(e.manager) ?? { id: e.manager, owes: 0, owed: 0, paidIn: 0, won: 0 };
    if (e.kind === 'charge') l.owes += e.amount;
    if (e.kind === 'payment') {
      l.owes -= e.amount;
      l.paidIn += e.amount;
    }
    if (e.kind === 'payout') {
      l.owed += e.amount;
      l.won += e.amount;
    }
    if (e.kind === 'paid_out') l.owed -= e.amount;
    out.set(e.manager, l);
  }
  return out;
}

export default function Bank() {
  const { season, managers, rules } = useLeague();
  const me = useMe();
  const c = useColors();
  const [entries, setEntries] = useState<BankEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [who, setWho] = useState<string>(me.id ?? 'josh');
  const [kind, setKind] = useState<BankKind>('payment');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);

  const year = season?.season;
  const signedIn = !!me.id && !!me.passcode;
  const load = useCallback(async () => {
    if (!year || !me.passcode) return;
    try {
      setEntries(await bankList(year, me.passcode));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setEntries((cur) => cur ?? []);
    }
  }, [year, me.passcode]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const lines = useMemo(() => balances(entries ?? []), [entries]);
  const name = (id: string) => managers[id]?.name ?? id;
  const buyIn = dollars(rules?.buyIn?.amount);
  const payTo = rules?.bank?.payTo || 'the commissioner';
  const presets = [
    ...(buyIn ? [{ label: `Dues ${money(buyIn)}`, note: 'Dues', amount: buyIn }] : []),
    { label: 'Pick’em', note: `Pick’em week ${season?.currentWeek ?? ''}`.trim(), amount: 0 },
    ...(rules?.payouts ?? []).map((p) => ({ label: `${p.place} ${p.amount}`, note: p.place, amount: dollars(p.amount) })),
    { label: 'Weekly high score', note: 'Weekly high score', amount: 0 },
  ];

  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  if (!signedIn) {
    return (
      <Page>
        <Heading big title="League bank" lede="Dues, pots and payouts. Only league members can see it: sign in from Settings with the league passcode and your PIN." />
        <Button label="Open Settings" onPress={() => router.push('/settings')} />
      </Page>
    );
  }
  if (!entries) {
    return (
      <Page onRefresh={load}>
        <Loading />
      </Page>
    );
  }

  const live = entries.filter((e) => !e.removed_at);
  const collected = live.filter((e) => e.kind === 'payment').reduce((a, e) => a + e.amount, 0);
  const paidOut = live.filter((e) => e.kind === 'paid_out').reduce((a, e) => a + e.amount, 0);
  const stillOwed = [...lines.values()].reduce((a, l) => a + Math.max(0, l.owes), 0);
  const mine = me.id ? lines.get(me.id) : undefined;
  const v = rules?.bank?.venmo?.replace(/^@/, '');
  const cash = rules?.bank?.cashApp?.replace(/^\$/, '');
  const dues = new Set(live.filter((e) => e.kind === 'charge' && /dues/i.test(e.note)).map((e) => e.manager));

  const save = async () => {
    const amt = Number(amount.replace(/[$,\s]/g, ''));
    if (!(amt > 0)) {
      setErr('Enter an amount.');
      return;
    }
    setBusy(true);
    try {
      await bankAdd(season.season, who, kind, amt, note, me.id!, me.passcode);
      setAmount('');
      setNote('');
      setShowForm(false);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const chargeDues = () => {
    const todo = ACTIVE.filter((id) => !dues.has(id));
    if (!buyIn || !todo.length) return;
    Alert.alert('Charge dues', `Add ${money(buyIn)} dues owed for ${todo.map(name).join(', ')}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Add',
        onPress: async () => {
          setBusy(true);
          try {
            for (const id of todo) await bankAdd(season.season, id, 'charge', buyIn, 'Dues', me.id!, me.passcode);
            await load();
          } catch (e) {
            setErr(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const remove = (e: BankEntry) =>
    Alert.alert('Remove this entry?', `${name(e.manager)} ${KINDS.find((k) => k.key === e.kind)?.verb} ${money(e.amount)}. It stays in the history as removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await bankRemove(e.id, me.id!, me.passcode);
            await load();
          } catch (x) {
            setErr(x instanceof Error ? x.message : String(x));
          }
        },
      },
    ]);

  const status = (l: Line) =>
    l.owes > 0.004 ? { text: `Owes ${money(l.owes)}`, color: c.down } : l.owed > 0.004 ? { text: `Owed ${money(l.owed)}`, color: c.up } : { text: l.paidIn ? 'Paid up' : '–', color: c.muted };

  return (
    <Page onRefresh={load} footnote={false}>
      <Heading
        big
        kicker={`${season.season} season`}
        title="League bank"
        lede={`Bookkeeping only: money goes to ${payTo} by Venmo or Cash App, and anyone in the league records it here.`}
      />
      {err ? <Note tone="warn">{err}</Note> : null}

      <Card featured style={{ gap: Space.md }}>
        <Kicker label="In the pot" color="rgba(243,245,239,0.8)" />
        <T kind="display" color="#fff" style={{ fontSize: 48 }}>
          {money(collected - paidOut)}
        </T>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[
            ['Collected', collected],
            ['Still owed', stillOwed],
            ['Paid out', paidOut],
          ].map(([label, n]) => (
            <View key={label as string}>
              <T kind="num" color="#fff">
                {money(n as number)}
              </T>
              <T kind="small" color="rgba(243,245,239,0.7)">
                {label}
              </T>
            </View>
          ))}
        </View>
      </Card>

      {mine ? (
        <Card style={{ gap: Space.md }}>
          <T style={{ fontSize: 17, fontWeight: '700' }}>
            {mine.owes > 0.004 ? `You owe ${money(mine.owes)}` : mine.owed > 0.004 ? `The pot owes you ${money(mine.owed)}` : 'You’re all square'}
          </T>
          {mine.owes > 0.004 && (v || cash) ? (
            <View style={{ gap: Space.sm }}>
              {v ? (
                <Button
                  label={`Pay ${payTo} with Venmo`}
                  onPress={() =>
                    Linking.openURL(
                      `venmo://paycharge?txn=pay&recipients=${encodeURIComponent(v)}&amount=${mine.owes.toFixed(2)}&note=${encodeURIComponent(`Kyle's 3rd Leg ${season.season}`)}`,
                    ).catch(() => Linking.openURL(`https://venmo.com/${encodeURIComponent(v)}`))
                  }
                />
              ) : null}
              {cash ? <Button kind="plain" label={`Pay ${payTo} with Cash App`} onPress={() => Linking.openURL(`https://cash.app/$${cash}/${mine.owes.toFixed(2)}`)} /> : null}
              <T kind="small" muted>
                After you pay, record it below (or ask {payTo} to).
              </T>
            </View>
          ) : null}
        </Card>
      ) : null}

      <View style={{ gap: Space.md }}>
        <Heading title="Everyone" />
        <Card style={{ gap: 0, paddingVertical: Space.xs }}>
          {ACTIVE.map((id, i) => {
            const l = lines.get(id)!;
            const st = status(l);
            return (
              <View
                key={id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line }}>
                <Avatar id={id} size={30} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }}>{name(id)}</T>
                  <T kind="small" muted>
                    Paid in {money(l.paidIn)}
                    {l.won ? ` · won ${money(l.won)}` : ''}
                  </T>
                </View>
                <T style={{ fontWeight: '700' }} color={st.color}>
                  {st.text}
                </T>
              </View>
            );
          })}
        </Card>
        {buyIn && ACTIVE.some((id) => !dues.has(id)) ? (
          <Button kind="plain" label={`Charge ${money(buyIn)} dues to everyone not charged yet`} onPress={chargeDues} disabled={busy} />
        ) : null}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Record" />
        {showForm ? (
          <Card style={{ gap: Space.md }}>
            <Kicker label="Who" />
            <Chips options={ACTIVE.map((id) => ({ key: id, label: name(id) }))} value={who} onChange={setWho} />
            <Segments options={KINDS.map((k) => ({ key: k.key, label: k.label }))} value={kind} onChange={setKind} />
            <Kicker label="Quick fill" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {presets.map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => {
                    setNote(p.note);
                    if (p.amount) setAmount(String(p.amount));
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: c.line }}>
                  <T kind="small">{p.label}</T>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Amount ($)"
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              style={{ color: c.text, fontSize: 18, backgroundColor: c.row, borderRadius: Radius.md, padding: Space.md }}
            />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Note (Dues, Pick’em week 15, Champion…)"
              placeholderTextColor={c.muted}
              maxLength={120}
              style={{ color: c.text, fontSize: 16, backgroundColor: c.row, borderRadius: Radius.md, padding: Space.md }}
            />
            <T kind="small" muted>
              {name(who)} {KINDS.find((k) => k.key === kind)!.verb} {amount ? `$${amount.replace(/^\$/, '')}` : '…'}
              {note ? ` · ${note}` : ''}. Recorded by {name(me.id!)}.
            </T>
            <Button label={busy ? 'Saving…' : 'Save'} onPress={save} disabled={busy} />
            <Button kind="plain" label="Cancel" onPress={() => setShowForm(false)} />
          </Card>
        ) : (
          <Button label="Record a payment, charge or payout" onPress={() => setShowForm(true)} />
        )}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="History" />
        {entries.length ? (
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {entries
              .filter((e) => showRemoved || !e.removed_at)
              .map((e, i) => (
                <Pressable
                  key={e.id}
                  onLongPress={() => !e.removed_at && remove(e)}
                  style={{ paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line, opacity: e.removed_at ? 0.5 : 1, gap: 2 }}>
                  <T style={{ fontSize: 15, textDecorationLine: e.removed_at ? 'line-through' : 'none' }}>
                    <T style={{ fontWeight: '700', fontSize: 15 }}>{name(e.manager)}</T> {KINDS.find((k) => k.key === e.kind)?.verb} {money(e.amount)}
                    {e.note ? ` · ${e.note}` : ''}
                  </T>
                  <T kind="small" muted>
                    {new Date(e.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · recorded by {name(e.created_by)}
                    {e.removed_at ? ` · removed by ${name(e.removed_by ?? '')}` : ''}
                  </T>
                </Pressable>
              ))}
          </Card>
        ) : (
          <Empty title="Nothing recorded yet" body="Start with “Charge dues to everyone,” then record payments as they come in." />
        )}
        <T kind="small" muted>
          Press and hold an entry to remove it.{' '}
          <T kind="small" color={c.accentText} onPress={() => setShowRemoved(!showRemoved)}>
            {showRemoved ? 'Hide removed' : 'Show removed'}
          </T>
        </T>
      </View>
      <Divider />
    </Page>
  );
}
