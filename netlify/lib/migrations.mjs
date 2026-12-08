// One time updates applied to the live list the first time the function runs after a deploy.
// Matches by permit number: an existing record only gets its expiration (and a note) updated,
// a missing record is added. Each migration key runs once, then is remembered in the store.
const EST = " Expiration is an estimate (6 months from the 11/06/2026 extension). Confirm on the city portal and edit if it differs.";
export const MIGRATIONS = [
  { key: "2026-12-01-permit-extensions", items: [
    {id:"permit-BRCM-25-020042",kind:"Permit",status:"Issued",address:"1713 Druid Hill Ave",number:"BRCM-25-020042",entity:"",ptype:"Building",issued:"",expires:"2027-05-06",link:"",notes:"Extension B-EXT-26-05711 filed 11/05/2026, approved and paid. Expiration taken from the city record list dated 11/19/2026. Each extension runs 180 days. HVAC is pulled separately by the HVAC vendor."},
    {id:"permit-BRCM-26-008408",kind:"Permit",status:"Issued",address:"1713 Druid Hill Ave",number:"BRCM-26-008408",entity:"",ptype:"Plumbing",issued:"",expires:"2027-05-10",link:"",notes:"Extension B-EXT-26-05710 filed 11/05/2026, approved and paid. Expiration taken from the city record list dated 11/19/2026. Replace 24 plumbing fixtures, water and waste replacement, 2 electric hot water heaters, 2 garbage disposals, sump pump."},
    {id:"permit-BRCM-26-006902",kind:"Permit",status:"Issued",address:"1713 Druid Hill Ave",number:"BRCM-26-006902",entity:"",ptype:"Electrical",issued:"",expires:"2027-05-10",link:"",notes:"Extension B-EXT-26-05709 filed 11/05/2026, approved and paid. Expiration taken from the city record list dated 11/19/2026. Two 200 amp services, 3 meters, 30 circuits, 75 fixtures and devices."},
    {id:"permit-BRCM-25-014926",kind:"Permit",status:"Issued",address:"731 Newington Ave",number:"BRCM-25-014926",entity:"",ptype:"Building",issued:"",expires:"2027-05-06",link:"",notes:"Extension B-EXT-26-05733 filed 11/06/2026, approved and paid." + EST},
    {id:"permit-BRCM-25-014505",kind:"Permit",status:"Issued",address:"731 Newington Ave",number:"BRCM-25-014505",entity:"",ptype:"Other",issued:"",expires:"2027-05-06",link:"",notes:"Trades permit (electrical, plumbing, and mechanical scope). Reinstatement B-EXT-26-05740 filed 11/06/2026 and paid." + EST},
    {id:"permit-BRCM-25-008145",kind:"Permit",status:"Issued",address:"2032 McCulloh St",number:"BRCM-25-008145",entity:"",ptype:"Building",issued:"",expires:"2027-05-06",link:"",notes:"Extension B-EXT-26-05743 filed 11/06/2026, approved and paid." + EST},
    {id:"permit-BRCM-26-002417",kind:"Permit",status:"Issued",address:"2032 McCulloh St",number:"BRCM-26-002417",entity:"",ptype:"Electrical and Plumbing",issued:"",expires:"2027-05-06",link:"",notes:"Extension B-EXT-26-05744 filed 11/06/2026, approved and paid." + EST}
  ]},
  { key: "2026-12-08-permit-1423-mcculloh-facade-deck-hvac", items: [
    {id:"permit-BRCM-26-022116",kind:"Permit",status:"Issued",address:"1423 McCulloh St",number:"BRCM-26-022116",entity:"Druid Hill 11, LLC",ptype:"Building and HVAC",issued:"2026-11-09",expires:"2027-11-09",link:"",notes:"Applicant Duckett Management. Maryland Home Improvement Contractor: Danielle Duckett, license 170398. HVAC master contractor Brian K Miller, license 50701. Work cost $65,000. CHAP facade work: front masonry and stoop cleaned by the gentlest means only (no sandblasting or high pressure washing), wood repairs to cornice, windows, door and transom trim with Dutchman repairs, basement door replaced, two wrought railings at the basement stairwell, lantern sconce, mailbox, camera and intercom mounted to the door surround only, paint colors SW6258 Tricorn Black and SW6523 Denim. Rear: 3 story pressure treated deck with stair to grade, window openings converted to doors at floors 2 and 3, new rear doors at the basement and floor 1, eight new windows. The scope text on the printed permit is cut off after the window line. Mechanical fees for two 3 ton AC systems. Block/Lot 0378 020. Fees $191, balance $0. Required inspections: alterations framing, insulation, final. Decks footing and final. Mechanical rough in and final."}
  ]}
];

export function applyMigration(items, m) {
  for (const it of m.items) {
    const i = items.findIndex((x) => x.number === it.number || x.id === it.id);
    if (i > -1) {
      const old = items[i];
      items[i] = { ...old, expires: it.expires, notes: (old.notes ? old.notes + " " : "") + it.notes };
    } else items.push({ ...it });
  }
  return items;
}
