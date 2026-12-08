import { sumMoney } from "@/lib/money";

export type Line = {
  id: string;
  person_id: string;
  for_name: string;
  is_proxy: boolean;
  picked_by_participant_id: string;
  picked_by_name: string;
  party_item_id: string;
  item_name: string;
  image_path: string | null;
  qty: number;
  note: string | null;
  unit_price: number;
  line_total: number;
  is_purchased: boolean;
  is_handed_out: boolean;
};

export type ItemTally = {
  partyItemId: string;
  name: string;
  imagePath: string | null;
  unitPrice: number;
  qty: number;
  total: number;
  purchased: boolean;
  notes: string[];
};

export function tallyByItem(lines: Line[]): ItemTally[] {
  const map = new Map<string, ItemTally>();
  for (const l of lines) {
    const t = map.get(l.party_item_id) ?? {
      partyItemId: l.party_item_id,
      name: l.item_name,
      imagePath: l.image_path,
      unitPrice: l.unit_price,
      qty: 0,
      total: 0,
      purchased: true,
      notes: [],
    };
    t.qty += l.qty;
    t.total = sumMoney([t.total, l.line_total]);
    t.purchased &&= l.is_purchased;
    if (l.note) t.notes.push(`${l.for_name}: ${l.note}`);
    map.set(l.party_item_id, t);
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
}

export type PersonGroup = {
  personId: string;
  name: string;
  isProxy: boolean;
  pickedBy: string;
  lines: Line[];
  qty: number;
  total: number;
  handedOut: boolean;
};

export function groupByPerson(lines: Line[]): PersonGroup[] {
  const map = new Map<string, PersonGroup>();
  for (const l of lines) {
    const g = map.get(l.person_id) ?? {
      personId: l.person_id,
      name: l.for_name,
      isProxy: l.is_proxy,
      pickedBy: l.picked_by_name,
      lines: [],
      qty: 0,
      total: 0,
      handedOut: true,
    };
    g.lines.push(l);
    g.qty += l.qty;
    g.total = sumMoney([g.total, l.line_total]);
    g.handedOut &&= l.is_handed_out;
    map.set(l.person_id, g);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function grandTotal(lines: Line[]): number {
  return sumMoney(lines.map((l) => l.line_total));
}

export function totalQty(lines: Line[]): number {
  return lines.reduce((n, l) => n + l.qty, 0);
}
