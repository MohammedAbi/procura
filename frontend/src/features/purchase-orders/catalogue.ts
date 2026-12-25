export const suppliers = [
  "Nordvik Analytical",
  "Fjordlab Instruments",
  "Arctic Metrology",
  "Vestfjord Supply",
  "Polar Service",
  "Skagerak Scientific",
  "Bergdal Analysis",
  "Havstrand Equipment",
  "Nordlys Calibration",
  "Sandvik Labware",
  "Fjellheim Technical",
  "Sundby Chemicals",
  "Boreal Testing",
  "Solstrand Instruments",
  "Vikdal Precision",
];
export const contacts = [
  "Erik Hansen",
  "Liv Dale",
  "Nora Strand",
  "Jon Moe",
  "Eva Vik",
  "Ida Berg",
];
export const catalogue: [string, string, ...string[]][] = [
  [
    "External Laboratory Analysis",
    "Lubricant testing",
    "ICP in lube oil",
    "Viscosity at 40°C",
    "Water content",
    "FTIR oil analysis",
    "Particle count",
    "Sulphur analysis",
    "Density at 15°C",
  ],
  [
    "Laboratory Equipment",
    "Sample preparation",
    "Benchtop centrifuge",
    "Vortex mixer",
    "Pipette stand",
    "Vacuum pump",
    "Tube rack",
    "Precision balance",
    "Drying oven",
  ],
  [
    "Calibration",
    "Annual calibration",
    "Pressure gauge calibration",
    "Balance verification",
    "Temperature mapping",
    "Pipette calibration",
    "Flow meter test",
    "Thermometer certification",
    "Torque verification",
  ],
  [
    "Consumables",
    "Sampling supplies",
    "Glass vials",
    "Syringe filters",
    "Sample bottles",
    "Nitrile gloves",
    "Pipette tips",
    "Bottle caps",
    "Filter paper",
  ],
  [
    "Maintenance",
    "Instrument service",
    "Pump inspection",
    "Detector cleaning",
    "Seal replacement",
    "Leak testing",
    "Annual service",
    "Filter replacement",
    "Valve inspection",
  ],
  [
    "Chemicals",
    "Reference materials",
    "Buffer solution",
    "Conductivity standard",
    "Reference oil",
    "Cleaning solution",
    "Purified water",
    "Salt standard",
    "Certified gas mixture",
  ],
];
export function pick<T>(values: readonly T[], i: number): T {
  return values[i % values.length]!;
}
export const directory = suppliers.map((name, i) => ({
  name,
  number: "S" + (1001 + i),
  organization: String(990000000 + i),
  contact: pick(contacts, i),
  email: "orders" + i + "@example.invalid",
  currency: pick(["GBP", "NOK", "EUR", "USD", "SEK", "DKK"], i),
}));
export const categories = [
  ...catalogue.map((row) => row[0]),
  "Consulting Services",
  "Transportation",
  "IT Equipment",
  "Other",
];
export const products = catalogue.flatMap(([category, , ...items], i) =>
  items.map((description, j) => ({
    category,
    description,
    code: "LAB-" + (100 + i * 10 + j),
    unit: ["Consumables", "Chemicals"].includes(category)
      ? "pack"
      : category === "Laboratory Equipment"
        ? "pcs"
        : "service",
    price: pick([25, 104, 100, 75, 50, 80, 120], j) * (1 + i),
  })),
);
