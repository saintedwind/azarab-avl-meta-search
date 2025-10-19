// App.tsx — AVL Meta-Search Platform (US Boiler Vendors, ASME + National Board)
// UI unchanged (shadcn). Real vendors are loaded at runtime.
// Put your JSON here (either is fine):
//   A) src/data/vendors_us_boilers_asme_nbbi.json  (dynamic import)
//   B) public/data/vendors_us_boilers_asme_nbbi.json (fetch fallback)
//
// Tip for GitHub Pages: JSON will be served under `${import.meta.env.BASE_URL}data/...`

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Download, Upload, Search, Database, Building2, Factory, Globe, ShieldCheck, Filter, CheckCircle2, AlertCircle } from "lucide-react";

// ------------------------------------
// Types
// ------------------------------------
type Source = {
  id: string;
  name: string;
  region: string;
  categories: string[];
  trustLevel: number; // 0..1
  lastUpdated: string; // YYYY-MM-DD
};

type Vendor = {
  name: string;
  country: string;
  industries: string[];
  categories: string[];
  products: string[];
  certifications: string[];     // e.g., ["ASME","NBBI"]
  avlMemberships: string[];     // e.g., ["asme","nbbi"]
};

type Store = {
  sources: Source[];
  vendors: Vendor[];
};

// ------------------------------------
// Static Sources (unchanged UI block)
// ------------------------------------
const SEED_SOURCES: Source[] = [
  { id: "asme",  name: "ASME Certificate Holders",         region: "USA",           categories: ["Boilers","Pressure Vessels","Piping"], trustLevel: 0.98, lastUpdated: "2025-09-30" },
  { id: "nbbi",  name: "National Board (NBBI) Directory",  region: "USA",           categories: ["Boilers","Repairs","Pressure Relief"], trustLevel: 0.96, lastUpdated: "2025-10-01" },
  { id: "api",   name: "API Composite List",               region: "Global",        categories: ["Oil & Gas","Valves","Pipes","Pumps"],  trustLevel: 0.95, lastUpdated: "2025-10-01" },
  { id: "lr",    name: "Lloyd's Register (LR) Approved",   region: "Global/Europe", categories: ["Steel","Valves","Pressure Equipment","Marine"], trustLevel: 0.92, lastUpdated: "2025-09-01" },
  { id: "dnv",   name: "DNV Approval Finder",              region: "Global/Europe", categories: ["Marine","Offshore","Materials","Components"], trustLevel: 0.93, lastUpdated: "2025-07-12" },
  { id: "aramco",name: "Saudi Aramco Approved Manufacturers", region: "Middle East/Global", categories: ["Pipes","Valves","Coatings","Materials"], trustLevel: 0.91, lastUpdated: "2025-08-05" },
  { id: "adnoc", name: "ADNOC/ADCO AVL",                   region: "Middle East/Global", categories: ["Valves","Pipelines","Oilfield Equipment"], trustLevel: 0.88, lastUpdated: "2025-06-15" },
  { id: "eil",   name: "Engineers India Ltd (EIL) AVL",    region: "India/Global",  categories: ["Boilers","Heat Exchangers","Pressure Vessels","Electrical","Instrumentation"], trustLevel: 0.90, lastUpdated: "2025-09-18" },
  { id: "selo",  name: "China SELO",                       region: "China",         categories: ["Boilers","Pressure Vessels","Pressure Piping"], trustLevel: 0.94, lastUpdated: "2025-08-25" },
  { id: "ifi",   name: "Inspection-for-Industry",          region: "Global",        categories: ["Rotating","Fixed","Electrical","Instrumentation"], trustLevel: 0.80, lastUpdated: "2025-09-10" },
];

// ------------------------------------
// UI Constants (unchanged)
// ------------------------------------
const INDUSTRIES = ["Boiler","Turbine","Mining","Pressure Vessels","Heat Exchangers","Power","Process","Oil & Gas","Marine"];
const CATEGORY_BY_INDUSTRY: Record<string, string[]> = {
  Boiler: ["Boilers","Burners","HRSG","Boiler Islands"],
  Turbine: ["Steam Turbines","Gas Turbines","Turbomachinery"],
  Mining: ["Crushers","Mills","Flotation","Conveyors","Screens"],
  "Pressure Vessels": ["Pressure Vessels","Columns","Reactors","Tanks"],
  "Heat Exchangers": ["Shell-and-Tube","Plate HX","Air-Cooled"],
  Power: ["Boilers","Turbines","Pipes","Valves","Pumps"],
  Process: ["Valves","Pumps","Instrumentation","Compressors"],
  "Oil & Gas": ["Pipes","Valves","Pumps","Separators"],
  Marine: ["Marine Equipment","Valves","Engines","HX"],
};
const CERT_BADGES = ["ASME","NBBI","API","LR","DNV","SELO"] as const;

// ------------------------------------
// Local Storage
// ------------------------------------
const LS_KEY = "avl_meta_search_data_v1";

// Load/save store (sources + vendors)
function loadStore(): Store {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { sources: SEED_SOURCES, vendors: [] };
    const parsed = JSON.parse(raw);
    return {
      sources: parsed.sources || SEED_SOURCES,
      vendors: parsed.vendors || [],
    };
  } catch {
    return { sources: SEED_SOURCES, vendors: [] };
  }
}
function saveStore(store: Store) {
  localStorage.setItem(LS_KEY, JSON.stringify(store));
}

// ------------------------------------
// Scoring (unchanged)
// ------------------------------------
function daysSince(dateStr: string) {
  const d = new Date(dateStr).getTime();
  const now = Date.now();
  return Math.max(1, Math.floor((now - d) / (1000 * 60 * 60 * 24)));
}
function scoreVendor(
  v: Vendor,
  opts: {
    sources: Source[];
    targetIndustry?: string;
    targetCategory?: string;
    productQuery?: string;
    preferredRegions: string[];
    minTrust: number;
  }
) {
  const { sources, targetIndustry, targetCategory, productQuery, preferredRegions, minTrust } = opts;

  let membershipScore = 0;
  v.avlMemberships.forEach((sid) => {
    const s = sources.find((x) => x.id === sid);
    if (!s) return;
    if (s.trustLevel < minTrust) return;
    const freshness = Math.max(0.5, 1.5 - Math.log10(daysSince(s.lastUpdated) + 1));
    membershipScore += s.trustLevel * freshness;
  });

  const certWeight = v.certifications.reduce((acc, c) => {
    const w = { ASME: 1.2, NBBI: 1.0, API: 1.0, LR: 0.9, DNV: 0.9, SELO: 1.1 }[
      c as unknown as keyof typeof CERT_BADGES
    ] as number | undefined;
    return acc + (w ?? 0.7);
  }, 0);

  const industryMatch = opts.targetIndustry
    ? v.industries.some((i) => i.toLowerCase().includes(opts.targetIndustry!.toLowerCase())) ? 1 : 0
    : 0.5;

  const categoryMatch = opts.targetCategory
    ? v.categories.some((c) => c.toLowerCase().includes(opts.targetCategory!.toLowerCase())) ? 1 : 0
    : 0.5;

  const vendorRegions = v.avlMemberships.map((sid) => sources.find((s) => s.id === sid)?.region || "");
  const regionBonus = preferredRegions.length
    ? vendorRegions.some((r) => preferredRegions.some((p) => r.toLowerCase().includes(p.toLowerCase()))) ? 1 : 0
    : 0.5;

  const productBonus = productQuery
    ? v.products.concat(v.categories).some((p) => p.toLowerCase().includes(productQuery.toLowerCase())) ? 0.6 : 0
    : 0.2;

  const score =
    membershipScore * 0.5 +
    certWeight * 0.2 +
    industryMatch * 0.1 +
    categoryMatch * 0.1 +
    regionBonus * 0.07 +
    productBonus * 0.03;

  return Number(score.toFixed(4));
}

// ------------------------------------
// Small UI helpers (unchanged)
// ------------------------------------
function Pill({ children }: { children: React.ReactNode }) {
  return <span className="px-2 py-1 rounded-full text-xs bg-gray-100">{children}</span>;
}
function Section({ title, children, icon }: { title: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      <div className="grid gap-3">{children}</div>
    </div>
  );
}
function Banner({ type = "ok", message }: { type?: "ok" | "warn"; message: string }) {
  return (
    <div
      className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg ${
        type === "ok" ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
      }`}
    >
      {type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      <span>{message}</span>
    </div>
  );
}

// ------------------------------------
// MAIN APP (UI unchanged)
// ------------------------------------
export default function App() {
  const [store, setStore] = useState<Store>(loadStore());
  const [industry, setIndustry] = useState<string>("Boiler");
  const [category, setCategory] = useState<string>("");
  const [product, setProduct] = useState<string>("");
  const [regions, setRegions] = useState<string[]>(["Global", "USA", "Europe", "China"]);
  const [minTrust, setMinTrust] = useState<number>(0.8);
  const [companyQuery, setCompanyQuery] = useState<string>("");

  const [flashMsg, setFlashMsg] = useState<string>("");
  const [searchTick, setSearchTick] = useState<number>(0);
  const [checkTick, setCheckTick] = useState<number>(0);

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const companyRef = useRef<HTMLDivElement | null>(null);

  // Persist store
  useEffect(() => {
    saveStore(store);
  }, [store]);

  // Default category on industry change
  useEffect(() => {
    const firstCat = CATEGORY_BY_INDUSTRY[industry]?.[0] || "";
    setCategory(firstCat);
  }, [industry]);

  // Load real vendors once at startup if vendors list is empty
  useEffect(() => {
    let cancelled = false;

    async function loadRealVendors() {
      if (store.vendors && store.vendors.length > 0) return; // already loaded/imported

      // 1) Try dynamic import from src/ (requires bundler support)
      try {
        // @ts-ignore — dynamic JSON at runtime (Vite supports this if resolveJsonModule is enabled)
        const mod = await import("./data/vendors_us_boilers_asme_nbbi.json");
        if (!cancelled && mod && Array.isArray(mod.default)) {
          setStore({ sources: SEED_SOURCES, vendors: mod.default as Vendor[] });
          setFlashMsg("Loaded real ASME + NBBI vendors.");
          setTimeout(() => setFlashMsg(""), 1800);
          return;
        }
      } catch {
        // Fall back to fetch from public/data
      }

      // 2) Fetch from public/data (works on GitHub Pages with base path)
      try {
        const url = `${import.meta.env.BASE_URL || "/"}data/vendors_us_boilers_asme_nbbi.json`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Fetch failed");
        const json = (await res.json()) as Vendor[];
        if (!cancelled) {
          setStore({ sources: SEED_SOURCES, vendors: json });
          setFlashMsg("Loaded real ASME + NBBI vendors.");
          setTimeout(() => setFlashMsg(""), 1800);
        }
      } catch {
        if (!cancelled) {
          setStore({ sources: SEED_SOURCES, vendors: [] });
          setFlashMsg("Could not load real vendors. Use Import (JSON).");
          setTimeout(() => setFlashMsg(""), 2500);
        }
      }
    }

    loadRealVendors();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ranked = useMemo(() => {
    void searchTick;
    const list = (store.vendors || []).map((v) => ({
      v,
      score: scoreVendor(v, {
        sources: store.sources,
        targetIndustry: industry,
        targetCategory: category,
        productQuery: product,
        preferredRegions: regions,
        minTrust,
      }),
    }));
    return list.sort((a, b) => b.score - a.score);
  }, [store, industry, category, product, regions, minTrust, searchTick]);

  const lookup = useMemo(() => {
    void checkTick;
    if (!companyQuery.trim()) return null;
    const v = (store.vendors || []).find((x) => x.name.toLowerCase() === companyQuery.toLowerCase());
    if (!v) return { exists: false } as const;
    const memberships = v.avlMemberships
      .map((sid) => store.sources.find((s) => s.id === sid))
      .filter(Boolean) as Source[];
    return { exists: true, vendor: v, memberships } as const;
  }, [companyQuery, store, checkTick]);

  // Import/Export
  const handleExport = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "avl_data_export.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.sources || !parsed.vendors) throw new Error("Invalid schema");
        setStore({ sources: parsed.sources, vendors: parsed.vendors });
        setFlashMsg("Dataset imported successfully.");
        setTimeout(() => setFlashMsg(""), 2000);
      } catch {
        alert("Invalid JSON file. Expected { sources: [], vendors: [] } schema.");
      }
    };
    reader.readAsText(file);
  };

  // Buttons
  const handleSearch = () => {
    setSearchTick((t) => t + 1);
    setFlashMsg("Search updated. Showing ranked vendors.");
    setTimeout(() => setFlashMsg(""), 1800);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const handleCheck = () => {
    setCheckTick((t) => t + 1);
    setFlashMsg("Company check complete.");
    setTimeout(() => setFlashMsg(""), 1800);
    companyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const onKeyDownSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };
  const onKeyDownCompany = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleCheck();
  };

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8">
      <header className="flex items-start md:items-center justify-between gap-4 flex-col md:flex-row">
        <div>
          <h1 className="text-3xl font-bold">AVL Meta-Search Platform</h1>
          <p className="text-sm text-gray-600 mt-1">
            Search across multiple trusted AVLs to find vetted vendors for boilers, turbines, mining, pressure vessels, and heat exchangers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <div className="relative">
            <input type="file" accept="application/json" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleImport} />
            <Button variant="secondary">
              <Upload className="w-4 h-4 mr-2" />
              Import
            </Button>
          </div>
        </div>
      </header>

      {flashMsg && <Banner type="ok" message={flashMsg} />}

      <Tabs defaultValue="finder" className="w-full">
        <TabsList className="grid grid-cols-2 w-full md:w-auto">
          <TabsTrigger value="finder">Vendor Finder</TabsTrigger>
          <TabsTrigger value="checker">Company Checker</TabsTrigger>
        </TabsList>

        {/* Vendor Finder */}
        <TabsContent value="finder">
          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-6 space-y-6">
              <Section title="Search Criteria" icon={<Filter className="w-5 h-5" />}>
                <div className="grid md:grid-cols-5 gap-4">
                  <div className="col-span-1">
                    <Label>Industry</Label>
                    <Select value={industry} onValueChange={setIndustry}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select industry" />
                      </SelectTrigger>
                      <SelectContent>
                        {INDUSTRIES.map((i) => (
                          <SelectItem key={i} value={i}>
                            {i}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-1">
                    <Label>Equipment / Category</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {(CATEGORY_BY_INDUSTRY[industry] || []).map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Label>Product / Keyword (optional)</Label>
                    <Input
                      className="mt-1"
                      placeholder="e.g., Shell-and-Tube, Steam Turbine, OCTG"
                      value={product}
                      onChange={(e) => setProduct(e.target.value)}
                      onKeyDown={onKeyDownSearch}
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Min Source Trust</Label>
                    <div className="mt-2">
                      <Slider value={[minTrust]} min={0.5} max={1.0} step={0.01} onValueChange={(v) => setMinTrust(v[0])} />
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{minTrust.toFixed(2)}</div>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  <div className="col-span-2 flex flex-wrap gap-2 items-center">
                    <Label className="mr-2">Preferred Regions:</Label>
                    {["Global", "USA", "Europe", "China", "Middle East", "India"].map((r) => (
                      <Badge
                        key={r}
                        variant={regions.includes(r) ? "default" : "outline"}
                        className="cursor-pointer"
                        onClick={() =>
                          setRegions((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]))
                        }
                      >
                        {r}
                      </Badge>
                    ))}
                  </div>
                  <div className="col-span-1 flex items-end justify-end">
                    <Button onClick={handleSearch}>
                      <Search className="w-4 h-4 mr-2" />
                      Search
                    </Button>
                  </div>
                </div>
              </Section>

              <Section title="Results" icon={<Database className="w-5 h-5" />}>
                <div ref={resultsRef} className="grid gap-4">
                  {ranked.map(({ v, score }) => (
                    <Card key={v.name} className="rounded-2xl">
                      <CardContent className="p-4">
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-lg font-semibold">{v.name}</h3>
                              <Pill>{v.country}</Pill>
                            </div>
                            <div className="text-sm text-gray-600 mt-1 flex flex-wrap gap-2">
                              {v.categories.map((c) => (
                                <Badge key={c} variant="secondary">
                                  {c}
                                </Badge>
                              ))}
                            </div>
                            {v.products?.length ? (
                              <div className="text-xs text-gray-500 mt-2">Products: {v.products.join(", ")}</div>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-6">
                            <div className="text-right">
                              <div className="text-sm text-gray-500">Score</div>
                              <div className="text-2xl font-bold">{score.toFixed(2)}</div>
                            </div>
                            <div className="space-y-1">
                              <div className="text-sm text-gray-500">Certifications</div>
                              <div className="flex flex-wrap gap-2">
                                {v.certifications.map((c) => (
                                  <Badge key={c} variant="outline">
                                    <ShieldCheck className="w-3 h-3 mr-1" />
                                    {c}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3">
                          <div className="text-sm text-gray-500 mb-1">AVLs</div>
                          <div className="flex flex-wrap gap-2">
                            {v.avlMemberships.map((sid) => {
                              const s = store.sources.find((x) => x.id === sid);
                              if (!s) return null;
                              return (
                                <Badge key={sid} variant="outline" className="flex items-center gap-1">
                                  <Globe className="w-3 h-3" />
                                  {s.name}{" "}
                                  <span className="text-[10px] text-gray-500">({s.trustLevel.toFixed(2)})</span>
                                </Badge>
                              );
                            })}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </Section>

              <Section title="Data Sources" icon={<Building2 className="w-5 h-5" />}>
                <div className="grid md:grid-cols-2 gap-3">
                  {store.sources.map((s) => (
                    <Card key={s.id} className="rounded-2xl">
                      <CardContent className="p-4 space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">{s.name}</h4>
                          <Pill>{s.region}</Pill>
                        </div>
                        <div className="text-xs text-gray-500">Categories: {s.categories.join(", ")}</div>
                        <div className="text-xs text-gray-500">
                          Trust: {s.trustLevel.toFixed(2)} · Updated: {s.lastUpdated}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </Section>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Company Checker */}
        <TabsContent value="checker">
          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-6 space-y-6">
              <Section title="Find Company in AVLs" icon={<Search className="w-5 h-5" />}>
                <div className="grid md:grid-cols-3 gap-4 items-end">
                  <div className="md:col-span-2">
                    <Label>Company name</Label>
                    <Input
                      className="mt-1"
                      placeholder="Exact company name (e.g., Doosan Enerbility)"
                      value={companyQuery}
                      onChange={(e) => setCompanyQuery(e.target.value)}
                      onKeyDown={onKeyDownCompany}
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <Button onClick={handleCheck}>
                      <Search className="w-4 h-4 mr-2" />
                      Check
                    </Button>
                  </div>
                </div>
                <div ref={companyRef} />
                {lookup && (
                  <div className="mt-4">
                    {!lookup.exists ? (
                      <div className="text-red-600 text-sm">
                        Company not found in current dataset. Try importing more AVL data.
                      </div>
                    ) : (
                      <Card className="rounded-2xl">
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-semibold">{lookup.vendor.name}</h3>
                            <Pill>{lookup.vendor.country}</Pill>
                          </div>
                          <div className="text-sm text-gray-600 flex flex-wrap gap-2">
                            {lookup.vendor.categories.map((c) => (
                              <Badge key={c} variant="secondary">
                                {c}
                              </Badge>
                            ))}
                          </div>
                          <div className="text-xs text-gray-500">
                            Certifications: {lookup.vendor.certifications.join(", ")}
                          </div>
                          <div className="text-sm text-gray-700">Approved in:</div>
                          <div className="flex flex-wrap gap-2">
                            {lookup.memberships.map((s) => (
                              <Badge key={s.id} variant="outline">
                                <Factory className="w-3 h-3 mr-1" />
                                {s.name}
                              </Badge>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </Section>

              <Section title="Manage Data" icon={<Database className="w-5 h-5" />}>
                <p className="text-sm text-gray-600">
                  Use <strong>Export</strong> to download your current dataset. Use{" "}
                  <strong>Import</strong> to load JSON with schema:{" "}
                  <code>{`{ sources: Source[], vendors: Vendor[] }`}</code>. You can merge real AVLs from scrapers or manual curation.
                </p>
              </Section>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <footer className="text-xs text-gray-500 pt-4">
        <div>
          Scoring = 50% AVL-weighted membership · 20% certifications · 10% industry match · 10% category match · 7% region · 3%
          product keyword. Adjustable in code.
        </div>
      </footer>
    </div>
  );
}
