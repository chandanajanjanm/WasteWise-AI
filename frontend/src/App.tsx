import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Filter,
  KeyRound,
  Leaf,
  LockKeyhole,
  LogOut,
  Mail,
  Menu,
  MoreHorizontal,
  PackageCheck,
  Recycle,
  Search,
  Settings2,
  ShieldAlert,
  ShoppingBasket,
  Sparkles,
  Sprout,
  TrendingDown,
  TrendingUp,
  Truck,
  UserRound,
  UserRoundPlus,
  X,
} from "lucide-react";
import {
  getCurrentUser,
  registerAccount,
  signIn,
  signOut,
  type AuthUser,
} from "./services/auth";
import { getDailySales, type DailySale, type DailySalesResponse } from "./services/sales";

type Page =
  | "Overview"
  | "Inventory"
  | "Demand forecast"
  | "Expiry risk"
  | "Food waste"
  | "Discounts"
  | "Products"
  | "Sales history"
  | "Model health"
  | "Account";

type AccountMode = "create" | "sign-in";

const formatLongDate = (value = new Date()) =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value).toUpperCase();

const formatCalendarDate = (value: Date | string = new Date()) =>
  new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(
    typeof value === "string" ? new Date(`${value}T00:00:00`) : value,
  );

const formatDateInputValue = (value = new Date()) => {
  const localDate = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
};

const navigation: { label: Page; icon: typeof Leaf }[] = [
  { label: "Overview", icon: Sprout },
  { label: "Inventory", icon: PackageCheck },
  { label: "Demand forecast", icon: TrendingUp },
  { label: "Expiry risk", icon: ShieldAlert },
  { label: "Food waste", icon: Recycle },
  { label: "Discounts", icon: Sparkles },
  { label: "Products", icon: ShoppingBasket },
  { label: "Sales history", icon: CalendarDays },
  { label: "Model health", icon: Settings2 },
];

const inventory = [
  { name: "Organic whole milk", category: "Dairy", stock: 48, unit: "bottles", expiry: "Today", state: "Urgent", color: "mint" },
  { name: "Sourdough loaf", category: "Bakery", stock: 16, unit: "loaves", expiry: "Tomorrow", state: "At risk", color: "peach" },
  { name: "Baby spinach", category: "Produce", stock: 32, unit: "packs", expiry: "2 days", state: "At risk", color: "lime" },
  { name: "Greek yogurt", category: "Dairy", stock: 74, unit: "cups", expiry: "4 days", state: "Healthy", color: "lavender" },
  { name: "Red apples", category: "Produce", stock: 126, unit: "kg", expiry: "8 days", state: "Healthy", color: "rose" },
  { name: "Fresh cream", category: "Dairy", stock: 21, unit: "cartons", expiry: "3 days", state: "At risk", color: "cream" },
];

const forecast = [
  { day: "Mon", actual: 64, projected: 70 },
  { day: "Tue", actual: 76, projected: 73 },
  { day: "Wed", actual: 58, projected: 65 },
  { day: "Thu", actual: 82, projected: 78 },
  { day: "Fri", actual: 94, projected: 91 },
  { day: "Sat", actual: 109, projected: 104 },
  { day: "Sun", actual: 88, projected: 96 },
];

const riskBatches = [
  { item: "Organic whole milk", batch: "B-24018", remaining: 48, expiry: "Today", risk: "High", action: "Apply 15% off" },
  { item: "Sourdough loaf", batch: "B-24027", remaining: 16, expiry: "Tomorrow", risk: "High", action: "Feature in bakery" },
  { item: "Baby spinach", batch: "B-23994", remaining: 32, expiry: "2 days", risk: "Medium", action: "Bundle with salad" },
  { item: "Fresh cream", batch: "B-24011", remaining: 21, expiry: "3 days", risk: "Medium", action: "Apply 10% off" },
];

const products = [
  { name: "Organic whole milk", category: "Dairy", price: "$4.80", stock: "48 bottles", color: "mint", icon: "🥛" },
  { name: "Sourdough loaf", category: "Bakery", price: "$5.00", stock: "16 loaves", color: "peach", icon: "🍞" },
  { name: "Baby spinach", category: "Produce", price: "$4.50", stock: "32 packs", color: "lime", icon: "🥬" },
  { name: "Greek yogurt", category: "Dairy", price: "$2.50", stock: "74 cups", color: "lavender", icon: "🥣" },
  { name: "Red apples", category: "Produce", price: "$4.00/kg", stock: "126 kg", color: "rose", icon: "🍎" },
  { name: "Fresh cream", category: "Dairy", price: "$6.00", stock: "21 cartons", color: "cream", icon: "🥛" },
];

const foodPhotos: Record<string, string> = {
  "🥛": "/images/fresh-dairy.jpg",
  "🍞": "/images/artisan-bread.jpg",
  "🥬": "/images/market-produce.jpg",
  "🥣": "/images/yogurt.jpg",
  "🍎": "/images/orchard-apples.jpg",
};

const modelRows = [
  { name: "Demand forecast", type: "Regression", score: "0.738", metric: "R²", status: "Healthy", note: "MAE 3.80 units" },
  { name: "Expiry risk", type: "Classification", score: "0.950", metric: "ROC AUC", status: "Healthy", note: "F1 score 0.90" },
  { name: "Food waste", type: "Regression", score: "—", metric: "Baseline", status: "Needs data", note: "Zero-waste fallback selected" },
  { name: "Discount prototype", type: "Regression", score: "0.930", metric: "R²", status: "Simulated", note: "Not real customer response" },
];

function App() {
  const [page, setPage] = useState<Page>("Overview");
  const [period, setPeriod] = useState("This week");
  const [query, setQuery] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [accountMode, setAccountMode] = useState<AccountMode>("create");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authServiceError, setAuthServiceError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (active) setAuthUser(user);
      })
      .catch((error: unknown) => {
        if (active) {
          setAuthServiceError(
            error instanceof Error
              ? error.message
              : "Could not check the WasteWise authentication service.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredInventory = useMemo(
    () => inventory.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  const filteredProducts = useMemo(
    () => products.filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(productQuery.toLowerCase())),
    [productQuery],
  );

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function navigateTo(nextPage: Page) {
    setPage(nextPage);
    setQuery("");
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openAccount(mode: AccountMode) {
    setAccountMode(mode);
    navigateTo("Account");
  }

  async function handleSignOut() {
    try {
      await signOut();
      setAuthUser(null);
      notify("You’ve signed out of WasteWise.");
      navigateTo("Overview");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-left" aria-hidden="true" />
      <div className="ambient ambient-right" aria-hidden="true" />
      <div className="site-heading">
        <div className="heading-mark"><Recycle size={21} strokeWidth={2.8} /></div>
        <p>GOOD FOOD. GOOD FUTURE.</p>
        <h1>WasteWise <span>AI</span></h1>
        <div className="heading-caption"><span /> Thoughtful food management <span /></div>
      </div>

      <main className="workspace">
        <div className="workspace-topline" />
        <header className="topbar">
          <button className="brand" onClick={() => navigateTo("Overview")} aria-label="WasteWise home">
            <span className="brand-icon"><Recycle size={21} strokeWidth={2.8} /></span>
            <span>Waste<span>Wise</span></span>
          </button>
          <div className="topbar-actions">
            <span className="live-label"><i /> Sample workspace</span>
            <button
              className={`icon-button notification-trigger${notificationOpen ? " active" : ""}`}
              onClick={() => setNotificationOpen((open) => !open)}
              aria-label="Toggle notifications"
            >
              <Bell size={18} />
              <i className="notification-dot" />
            </button>
            {authUser ? (
              <>
                <span className="authenticated-user" title={authUser.email}>
                  <span className="authenticated-avatar">{authUser.username.slice(0, 1).toUpperCase()}</span>
                  <span className="authenticated-name">{authUser.username}<small>Signed in</small></span>
                </span>
                <button className="sign-in-button sign-out-button" onClick={handleSignOut} aria-label="Sign out">
                  <LogOut size={15} /><span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <button className="sign-in-button" onClick={() => openAccount("sign-in")} aria-label="Sign in">
                  <UserRound size={15} /><span>Sign in</span>
                </button>
                <button className="create-account-button" onClick={() => openAccount("create")} aria-label="Create account">
                  <UserRoundPlus size={15} /><span>Create account</span>
                </button>
              </>
            )}
            <button className="icon-button menu-trigger" onClick={() => setMobileNavOpen((open) => !open)} aria-label="Toggle navigation">
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
          {notificationOpen && (
            <div className="notification-popover">
              <div className="popover-heading"><strong>Today’s notes</strong><span className="tiny-count">2</span></div>
              <p><span className="notice-icon warning"><Clock3 size={14} /></span><span><strong>4 batches need attention</strong><small>Some items expire within 48 hours.</small></span></p>
              <p><span className="notice-icon success"><Check size={14} /></span><span><strong>Waste saved this week</strong><small>Your team rescued 38 kg of food.</small></span></p>
            </div>
          )}
        </header>

        {page !== "Account" && (
          <nav className={`main-nav${mobileNavOpen ? " open" : ""}`} aria-label="Main navigation">
            <div className="nav-links">
              {navigation.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  className={`nav-link${page === label ? " selected" : ""}`}
                  onClick={() => navigateTo(label)}
                >
                  <Icon size={15} strokeWidth={2} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div className="nav-footer"><span>Made for a fresher tomorrow</span><Leaf size={15} /></div>
          </nav>
        )}

        <section className="page-content">
          {page === "Overview" && <OverviewPage period={period} setPeriod={setPeriod} navigateTo={navigateTo} />}
          {page === "Inventory" && <InventoryPage items={filteredInventory} query={query} setQuery={setQuery} notify={notify} />}
          {page === "Demand forecast" && <ForecastPage period={period} setPeriod={setPeriod} />}
          {page === "Expiry risk" && <ExpiryPage notify={notify} navigateTo={navigateTo} />}
          {page === "Food waste" && <WastePage period={period} setPeriod={setPeriod} />}
          {page === "Discounts" && <DiscountsPage notify={notify} />}
          {page === "Products" && <ProductsPage items={filteredProducts} query={productQuery} setQuery={setProductQuery} notify={notify} />}
          {page === "Sales history" && <SalesPage query={query} setQuery={setQuery} />}
          {page === "Model health" && <ModelsPage />}
          {page === "Account" && (
            <AccountPage
              mode={accountMode}
              setMode={setAccountMode}
              serviceError={authServiceError}
              onAuthenticated={(user) => {
                setAuthUser(user);
                setAuthServiceError("");
                setPage("Overview");
                setMobileNavOpen(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          )}
        </section>
        {page !== "Account" && (
          <footer className="workspace-footer">
            <span><Recycle size={15} /> Small steps, fresher shelves.</span>
            <span>WasteWise <b>·</b> Less waste, more good</span>
          </footer>
        )}
      </main>
      <div className="page-bottom-note"><span /> Growing a better food future, together <span /></div>
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  );
}

function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        <div className="eyebrow"><span /> {eyebrow}</div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action && <div className="intro-action">{action}</div>}
    </div>
  );
}

function PeriodSelect({ period, setPeriod }: { period: string; setPeriod: (period: string) => void }) {
  return (
    <label className="select-control">
      <CalendarDays size={15} />
      <select value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Select reporting period">
        <option>This week</option>
        <option>Last week</option>
        <option>This month</option>
      </select>
      <ChevronDown size={14} className="select-chevron" />
    </label>
  );
}

function OverviewPage({
  period,
  setPeriod,
  navigateTo,
}: {
  period: string;
  setPeriod: (period: string) => void;
  navigateTo: (page: Page) => void;
}) {
  return (
    <>
      <PageIntro
        eyebrow={formatLongDate()}
        title={<>A little less waste.<br className="mobile-break" /> A lot more good.</>}
        description="Here’s how your store is making every fresh thing count."
        action={<PeriodSelect period={period} setPeriod={setPeriod} />}
      />
      <section className="hero-photo">
        <img src="/images/fresh-market.jpg" alt="Colorful fresh vegetables at a neighborhood market" />
        <div className="hero-photo-shade" />
        <div className="hero-copy">
          <span className="hero-tag"><Sprout size={13} /> FRESH FOOD, FULL OF POSSIBILITY</span>
          <h2>Good food deserves<br />a good ending.</h2>
          <p>A little care today makes a brighter tomorrow.</p>
          <button onClick={() => navigateTo("Expiry risk")}>Find a fresh start <ArrowRight size={15} /></button>
        </div>
        <div className="hero-badge"><span>THIS WEEK, YOU SAVED</span><strong>38.4 <small>kg</small></strong><i><Sprout size={13} /> of good food</i></div>
        <div className="hero-photo-dots" aria-hidden="true"><i /><i /><i /></div>
      </section>
      <div className="impact-strip">
        <div className="impact-icon"><Sprout size={21} /></div>
        <div><strong>You’re growing good habits</strong><span>Your team rescued the equivalent of <b>92 meals</b> this week. Keep it up!</span></div>
        <div className="impact-trend"><ArrowUpRight size={17} /> 12.8% <small>vs last week</small></div>
        <div className="impact-decoration" aria-hidden="true"><Leaf /><Leaf /><Leaf /></div>
      </div>

      <div className="stats-grid">
        <StatCard title="Food rescued" value="38.4" unit="kg" change="+12.8%" positive icon={<Sprout size={18} />} tint="lime" caption="vs. last week" />
        <StatCard title="Waste prevented" value="24" unit="items" change="+8.3%" positive icon={<Recycle size={18} />} tint="mint" caption="this week" />
        <StatCard title="Sales today" value="$1,284" unit="" change="+6.2%" positive icon={<ShoppingBasket size={18} />} tint="peach" caption="vs. same day last week" />
        <StatCard title="Needs attention" value="4" unit="batches" change="2 urgent" positive={false} icon={<Clock3 size={18} />} tint="lavender" caption="expiring in 48 hours" />
      </div>

      <div className="content-grid overview-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">A FRESH PERSPECTIVE</span><h3>Sales at a glance</h3><p>Daily sales alongside your forecast</p></div>
            <button className="subtle-button" onClick={() => navigateTo("Demand forecast")}>View forecast <ArrowRight size={14} /></button>
          </div>
          <LineChart />
          <div className="chart-legend"><span><i className="legend-actual" /> Actual sales</span><span><i className="legend-projected" /> Forecast</span><span className="chart-note">This week <ArrowUpRight size={13} /> 8.4%</span></div>
        </section>
        <section className="panel category-panel">
          <div className="panel-heading"><div><span className="panel-kicker">WHERE IT COUNTS</span><h3>Waste by category</h3><p>Saved from the bin this week</p></div><button className="more-button" aria-label="More category options"><MoreHorizontal size={20} /></button></div>
          <div className="category-list">
            <CategoryRow emoji="🥬" name="Produce" amount="16.2 kg" percent={78} tone="green" />
            <CategoryRow emoji="🥛" name="Dairy" amount="12.8 kg" percent={59} tone="blue" />
            <CategoryRow emoji="🍞" name="Bakery" amount="6.4 kg" percent={38} tone="orange" />
            <CategoryRow emoji="🥣" name="Other" amount="3.0 kg" percent={22} tone="purple" />
          </div>
          <button className="text-link" onClick={() => navigateTo("Food waste")}>Explore waste reports <ArrowRight size={14} /></button>
        </section>
      </div>

      <div className="content-grid lower-grid">
        <section className="panel attention-panel">
          <div className="panel-heading"><div><span className="panel-kicker">A GENTLE HEADS-UP</span><h3>Freshness watch</h3><p>A few things need a little love</p></div><button className="view-all-link" onClick={() => navigateTo("Expiry risk")}>See all <ArrowRight size={14} /></button></div>
          <div className="attention-list">
            {inventory.slice(0, 3).map((item, index) => (
              <div className="attention-row" key={item.name}>
                <ProductThumb color={item.color} emoji={["🥛", "🍞", "🥬"][index]} />
                <div className="attention-info"><strong>{item.name}</strong><span>{item.stock} {item.unit} · best before {item.expiry.toLowerCase()}</span></div>
                <span className={`status-pill ${item.state === "Urgent" ? "status-urgent" : "status-risk"}`}>{item.state}</span>
              </div>
            ))}
          </div>
          <button className="panel-bottom-link" onClick={() => navigateTo("Expiry risk")}>Review at-risk batches <ArrowRight size={14} /></button>
        </section>
        <section className="good-deed-card">
          <div className="deed-spark"><Sparkles size={17} /></div><span className="panel-kicker">YOUR GOOD DEED</span>
          <h3>That’s a lot of<br />good food saved.</h3>
          <p>38.4 kg could make about <strong>92 meals</strong> for your community.</p>
          <div className="meal-art" aria-hidden="true"><img src="/images/market-produce.jpg" alt="" loading="lazy" /></div>
          <button className="light-action">See your impact <ArrowRight size={15} /></button>
        </section>
      </div>
    </>
  );
}

function StatCard({
  title,
  value,
  unit,
  change,
  positive,
  icon,
  tint,
  caption,
}: {
  title: string;
  value: string;
  unit: string;
  change: string;
  positive: boolean;
  icon: React.ReactNode;
  tint: string;
  caption: string;
}) {
  return (
    <article className="stat-card">
      <div className="stat-top"><span className={`stat-icon ${tint}`}>{icon}</span><span className={`stat-change${positive ? "" : " neutral"}`}>{positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{change}</span></div>
      <div className="stat-value">{value}<span>{unit}</span></div>
      <div className="stat-title">{title}</div>
      <div className="stat-caption">{caption}</div>
    </article>
  );
}

function CategoryRow({ emoji, name, amount, percent, tone }: { emoji: string; name: string; amount: string; percent: number; tone: string }) {
  return (
    <div className="category-row">
      <span className="category-emoji"><img src={foodPhotos[emoji]} alt="" loading="lazy" /></span><span className="category-name">{name}</span>
      <span className="category-bar"><i className={tone} style={{ width: `${percent}%` }} /></span><strong>{amount}</strong>
    </div>
  );
}

function ProductThumb({ color, emoji }: { color: string; emoji: string }) {
  return <span className={`product-thumb ${color}`} aria-hidden="true"><img src={foodPhotos[emoji]} alt="" loading="lazy" /><span>{emoji}</span></span>;
}

function LineChart() {
  const points = forecast;
  const width = 650;
  const height = 192;
  const max = 125;
  const x = (index: number) => 28 + (index * (width - 56)) / (points.length - 1);
  const y = (value: number) => height - 24 - (value / max) * (height - 50);
  const line = (key: "actual" | "projected") =>
    points.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(point[key])}`).join(" ");
  const area = `${line("actual")} L ${x(points.length - 1)} ${height - 24} L ${x(0)} ${height - 24} Z`;

  return (
    <div className="chart-wrap">
      <div className="y-labels"><span>120</span><span>90</span><span>60</span><span>30</span></div>
      <svg className="line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily actual and forecast sales line chart">
        {[0, 1, 2, 3].map((lineIndex) => <line key={lineIndex} x1="24" x2={width - 12} y1={28 + lineIndex * 46} y2={28 + lineIndex * 46} className="chart-gridline" />)}
        <path d={area} className="chart-area" />
        <path d={line("projected")} className="chart-line projected-line" />
        <path d={line("actual")} className="chart-line actual-line" />
        {points.map((point, index) => <circle key={`projected-${point.day}`} cx={x(index)} cy={y(point.projected)} r="3" className="chart-point projected-point" />)}
        {points.map((point, index) => <circle key={`actual-${point.day}`} cx={x(index)} cy={y(point.actual)} r="4" className="chart-point actual-point" />)}
      </svg>
      <div className="x-labels">{points.map((point) => <span key={point.day}>{point.day}</span>)}</div>
    </div>
  );
}

function InventoryPage({
  items,
  query,
  setQuery,
  notify,
}: {
  items: typeof inventory;
  query: string;
  setQuery: (query: string) => void;
  notify: (message: string) => void;
}) {
  return (
    <>
      <PageIntro eyebrow="YOUR SHELVES, AT A GLANCE" title="Inventory" description="Know what’s fresh, what’s moving, and what needs a hand." action={<button className="primary-button" onClick={() => notify("Add stock is ready to connect to your inventory service.")}><PackageCheck size={16} /> Add stock</button>} />
      <div className="stats-grid compact-stats">
        <StatCard title="Active products" value="248" unit="" change="+12" positive icon={<ShoppingBasket size={18} />} tint="lime" caption="this month" />
        <StatCard title="Units on hand" value="3,482" unit="" change="In stock" positive icon={<PackageCheck size={18} />} tint="mint" caption="across all categories" />
        <StatCard title="Low stock" value="12" unit="items" change="Review" positive={false} icon={<TrendingDown size={18} />} tint="peach" caption="below reorder point" />
        <StatCard title="Near expiry" value="4" unit="batches" change="Act soon" positive={false} icon={<Clock3 size={18} />} tint="lavender" caption="within 48 hours" />
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar"><div><span className="panel-kicker">STORE STOCK</span><h3>Current inventory <span className="count-badge">{items.length}</span></h3></div><div className="table-tools"><SearchBox query={query} setQuery={setQuery} placeholder="Find a product..." /><button className="outline-button" onClick={() => notify("Showing all inventory categories.")}><Filter size={15} /> Filter</button><button className="icon-button export-button" onClick={() => notify("Your inventory report is ready to export.")} aria-label="Export inventory"><Download size={16} /></button></div></div>
        <InventoryTable items={items} />
      </section>
    </>
  );
}

function InventoryTable({ items }: { items: typeof inventory }) {
  return (
    <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>ON HAND</th><th>BEST BEFORE</th><th>STATUS</th><th /></tr></thead>
      <tbody>{items.map((item, index) => <tr key={item.name}><td><div className="table-product"><ProductThumb color={item.color} emoji={["🥛", "🍞", "🥬", "🥣", "🍎", "🥛"][index % 6]} /><strong>{item.name}</strong></div></td><td><span className="category-tag">{item.category}</span></td><td><strong>{item.stock}</strong> <span className="muted">{item.unit}</span></td><td>{item.expiry}</td><td><span className={`status-pill ${item.state === "Urgent" ? "status-urgent" : item.state === "At risk" ? "status-risk" : "status-healthy"}`}><i />{item.state}</span></td><td><button className="row-more" aria-label={`More options for ${item.name}`}><MoreHorizontal size={18} /></button></td></tr>)}</tbody>
    </table>{items.length === 0 && <div className="empty-state">No products match your search. Try another name.</div>}</div>
  );
}

function SearchBox({ query, setQuery, placeholder }: { query: string; setQuery: (value: string) => void; placeholder: string }) {
  return <label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} /><kbd>/</kbd></label>;
}

function ForecastPage({ period, setPeriod }: { period: string; setPeriod: (period: string) => void }) {
  return (
    <>
      <PageIntro eyebrow="A LITTLE LOOK AHEAD" title="Demand forecast" description="Plan tomorrow’s shelves with a forecast shaped by recent sales." action={<PeriodSelect period={period} setPeriod={setPeriod} />} />
      <div className="stats-grid compact-stats">
        <StatCard title="Expected sales" value="581" unit="units" change="+8.4%" positive icon={<TrendingUp size={18} />} tint="lime" caption="vs. previous week" />
        <StatCard title="Forecast error" value="3.80" unit="MAE" change="0.74 R²" positive icon={<Sparkles size={18} />} tint="mint" caption="chronological holdout score" />
        <StatCard title="Top moving item" value="109" unit="loaves" change="Saturday" positive icon={<ShoppingBasket size={18} />} tint="peach" caption="sourdough forecast" />
        <StatCard title="Reorder suggestions" value="8" unit="items" change="Review" positive={false} icon={<Truck size={18} />} tint="lavender" caption="based on expected demand" />
      </div>
      <section className="panel chart-panel expanded-chart">
        <div className="panel-heading"><div><span className="panel-kicker">SALES, WITH A LITTLE FORESIGHT</span><h3>Weekly demand</h3><p>Actual and projected units sold</p></div><span className="model-tag"><Sparkles size={13} /> AI forecast</span></div>
        <LineChart />
        <div className="chart-legend"><span><i className="legend-actual" /> Actual sales</span><span><i className="legend-projected" /> Forecasted sales</span><span className="chart-note">Forecast updates daily</span></div>
      </section>
      <section className="panel suggestion-panel"><div className="suggestion-icon"><Leaf size={19} /></div><div><strong>A fresh suggestion</strong><p>Weekend demand tends to lift bakery sales. Consider adding a few extra sourdough loaves to your Friday order.</p></div><span className="confidence-tag">Good confidence</span></section>
    </>
  );
}

function ExpiryPage({
  notify,
  navigateTo,
}: {
  notify: (message: string) => void;
  navigateTo: (page: Page) => void;
}) {
  return (
    <>
      <PageIntro eyebrow="FRESHNESS FIRST" title="Expiry risk" description="A timely nudge can help good food find a happy home." action={<button className="outline-button" onClick={() => notify("Expiry report prepared.")}><Download size={15} /> Export report</button>} />
      <div className="risk-summary"><div className="risk-signal"><ShieldAlert size={20} /></div><div><strong>4 batches could use a little attention</strong><span>Two items are best used today or tomorrow. A small markdown may help them move.</span></div><button className="primary-button" onClick={() => { notify("Suggested actions are ready for review."); navigateTo("Discounts"); }}>Review suggestions <ArrowRight size={15} /></button></div>
      <div className="stats-grid compact-stats">
        <StatCard title="High risk" value="2" unit="batches" change="Today" positive={false} icon={<Clock3 size={18} />} tint="peach" caption="best before within 24h" />
        <StatCard title="Medium risk" value="2" unit="batches" change="Soon" positive={false} icon={<ShieldAlert size={18} />} tint="lavender" caption="best before within 3 days" />
        <StatCard title="Estimated at risk" value="$216" unit="" change="4 items" positive={false} icon={<TrendingDown size={18} />} tint="mint" caption="current stock value" />
        <StatCard title="Rescued this week" value="24" unit="items" change="+8.3%" positive icon={<Sprout size={18} />} tint="lime" caption="kept on someone’s plate" />
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar"><div><span className="panel-kicker">FIRST IN, FIRST OUT</span><h3>Batches to keep an eye on <span className="count-badge">4</span></h3></div><button className="outline-button" onClick={() => notify("Showing high and medium risk batches.")}><Filter size={15} /> All risk levels</button></div>
        <div className="table-scroll"><table><thead><tr><th>PRODUCT / BATCH</th><th>REMAINING</th><th>BEST BEFORE</th><th>RISK</th><th>GENTLE NEXT STEP</th><th /></tr></thead><tbody>{riskBatches.map((batch, index) => <tr key={batch.batch}><td><div className="table-product"><ProductThumb color={["mint", "peach", "lime", "cream"][index]} emoji={["🥛", "🍞", "🥬", "🥛"][index]} /><span><strong>{batch.item}</strong><small className="table-subtext">{batch.batch}</small></span></div></td><td><strong>{batch.remaining}</strong> units</td><td>{batch.expiry}</td><td><span className={`status-pill ${batch.risk === "High" ? "status-urgent" : "status-risk"}`}><i />{batch.risk} risk</span></td><td><span className="action-recommendation">{batch.action}</span></td><td><button className="row-arrow" aria-label={`Review ${batch.item}`} onClick={() => { notify(`${batch.action} suggestion saved for review.`); navigateTo("Discounts"); }}><ArrowRight size={16} /></button></td></tr>)}</tbody></table></div>
      </section>
    </>
  );
}

function WastePage({ period, setPeriod }: { period: string; setPeriod: (period: string) => void }) {
  return (
    <>
      <PageIntro eyebrow="GOOD FOOD GOING FURTHER" title="Food waste" description="Every rescued ingredient is a small win worth celebrating." action={<PeriodSelect period={period} setPeriod={setPeriod} />} />
      <div className="impact-strip waste-impact"><div className="impact-icon"><Sprout size={21} /></div><div><strong>You saved 38.4 kg of food this week</strong><span>That’s around <b>92 meals</b> that didn’t go to waste.</span></div><button className="subtle-button">Share impact <ExternalLink size={14} /></button></div>
      <div className="stats-grid compact-stats">
        <StatCard title="Food saved" value="38.4" unit="kg" change="+12.8%" positive icon={<Sprout size={18} />} tint="lime" caption="compared to last week" />
        <StatCard title="Waste rate" value="2.4" unit="%" change="−0.6%" positive icon={<TrendingDown size={18} />} tint="mint" caption="lower than last week" />
        <StatCard title="Rescue value" value="$462" unit="" change="+9.1%" positive icon={<Leaf size={18} />} tint="peach" caption="estimated retail value" />
        <StatCard title="Meals equivalent" value="92" unit="meals" change="A good thing" positive icon={<ShoppingBasket size={18} />} tint="lavender" caption="food kept in good use" />
      </div>
      <div className="content-grid waste-grid">
        <section className="panel chart-panel">
          <div className="panel-heading"><div><span className="panel-kicker">STEADY, SUSTAINABLE PROGRESS</span><h3>Waste over time</h3><p>Weekly food waste and rescued food</p></div><button className="more-button"><MoreHorizontal size={20} /></button></div>
          <WasteBars />
          <div className="chart-legend"><span><i className="legend-actual" /> Food rescued</span><span><i className="legend-projected" /> Food wasted</span></div>
        </section>
        <section className="panel category-panel"><div className="panel-heading"><div><span className="panel-kicker">GOOD FOOD SAVED</span><h3>By category</h3><p>Food rescued this week</p></div><Sprout size={20} className="green-icon" /></div><div className="category-list"><CategoryRow emoji="🥬" name="Produce" amount="16.2 kg" percent={78} tone="green" /><CategoryRow emoji="🥛" name="Dairy" amount="12.8 kg" percent={59} tone="blue" /><CategoryRow emoji="🍞" name="Bakery" amount="6.4 kg" percent={38} tone="orange" /><CategoryRow emoji="🥣" name="Other" amount="3.0 kg" percent={22} tone="purple" /></div></section>
      </div>
      <section className="soft-note"><CircleHelp size={18} /><span><strong>About these numbers</strong> Waste predictions are still learning from a limited history, so treat them as a starting point—not a promise.</span></section>
    </>
  );
}

function WasteBars() {
  const values = [
    { week: "Sep 16", saved: 23, waste: 17 },
    { week: "Sep 23", saved: 27, waste: 15 },
    { week: "Sep 30", saved: 30, waste: 13 },
    { week: "Oct 07", saved: 34, waste: 12 },
    { week: "Oct 14", saved: 38, waste: 10 },
  ];
  return <div className="bar-chart">{values.map((value) => <div className="bar-group" key={value.week}><div className="bar-pair"><i className="bar-saved" style={{ height: `${value.saved * 3}px` }} /><i className="bar-waste" style={{ height: `${value.waste * 3}px` }} /></div><span>{value.week}</span></div>)}</div>;
}

function DiscountsPage({ notify }: { notify: (message: string) => void }) {
  return (
    <>
      <PageIntro eyebrow="A SMARTER WAY TO SAVE" title="Gentle discounts" description="Thoughtful markdowns can help fresh food find a new home." action={<span className="prototype-label"><Sparkles size={14} /> Prototype suggestions</span>} />
      <div className="prototype-banner"><div className="prototype-mark"><CircleHelp size={18} /></div><div><strong>A helpful note about these suggestions</strong><span>Discount scenarios are simulated prototypes—not evidence of real customer price response. Review every suggestion with your team.</span></div></div>
      <div className="stats-grid compact-stats">
        <StatCard title="Batches to review" value="4" unit="items" change="Today" positive={false} icon={<Clock3 size={18} />} tint="peach" caption="near their best-before date" />
        <StatCard title="Suggested markdown" value="10" unit="%" change="Average" positive icon={<Sparkles size={18} />} tint="lime" caption="across at-risk batches" />
        <StatCard title="Potential to rescue" value="89" unit="units" change="Estimate" positive icon={<Sprout size={18} />} tint="mint" caption="model-estimated sales" />
        <StatCard title="Model type" value="Simulated" unit="" change="Prototype" positive={false} icon={<CircleHelp size={18} />} tint="lavender" caption="not real price-response data" />
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar"><div><span className="panel-kicker">POTENTIAL SAVINGS</span><h3>Suggestions for your review</h3></div><button className="outline-button" onClick={() => notify("Discount recommendations exported.")}><Download size={15} /> Export</button></div>
        <div className="discount-cards">
          {[
            { emoji: "🥛", product: "Organic whole milk", batch: "B-24018 · 48 bottles · best before today", markdown: "15%", confidence: "Strong match", tone: "mint" },
            { emoji: "🍞", product: "Sourdough loaf", batch: "B-24027 · 16 loaves · best before tomorrow", markdown: "10%", confidence: "Worth a try", tone: "peach" },
            { emoji: "🥬", product: "Baby spinach", batch: "B-23994 · 32 packs · best before in 2 days", markdown: "10%", confidence: "Worth a try", tone: "lime" },
            { emoji: "🥛", product: "Fresh cream", batch: "B-24011 · 21 cartons · best before in 3 days", markdown: "5%", confidence: "Gentle nudge", tone: "lavender" },
          ].map((item) => <div className="discount-row" key={item.product}><ProductThumb color={item.tone} emoji={item.emoji} /><div className="discount-details"><strong>{item.product}</strong><span>{item.batch}</span><small><Sparkles size={12} /> {item.confidence} <span>·</span> simulated estimate</small></div><div className="discount-value"><span>Try</span><strong>{item.markdown}</strong><small>off</small></div><button className="outline-button discount-action" onClick={() => notify(`${item.markdown} suggestion for ${item.product} saved for review.`)}>Review <ArrowRight size={14} /></button></div>)}
        </div>
      </section>
      <section className="soft-note"><CircleHelp size={18} /><span><strong>Use your best judgment</strong> The discount model was trained on simulated scenarios only. Actual customer behavior may be different.</span></section>
    </>
  );
}

function ProductsPage({
  items,
  query,
  setQuery,
  notify,
}: {
  items: typeof products;
  query: string;
  setQuery: (query: string) => void;
  notify: (message: string) => void;
}) {
  return (
    <>
      <PageIntro eyebrow="EVERY GOOD THING, CATALOGUED" title="Products" description="A little home for everything your store has to offer." action={<button className="primary-button" onClick={() => notify("Product creation is ready to connect to your product service.")}><ShoppingBasket size={16} /> Add product</button>} />
      <div className="table-toolbar product-toolbar"><div><span className="panel-kicker">YOUR FRESH FINDS</span><h3>All products <span className="count-badge">{items.length}</span></h3></div><SearchBox query={query} setQuery={setQuery} placeholder="Find a product..." /></div>
      <div className="product-grid">{items.map((product) => <article className="product-card" key={product.name}><div className="product-card-top"><ProductThumb color={product.color} emoji={product.icon} /><button className="more-button" aria-label={`Options for ${product.name}`}><MoreHorizontal size={19} /></button></div><span className="category-tag">{product.category}</span><h3>{product.name}</h3><div className="product-card-footer"><strong>{product.price}</strong><span>{product.stock} on hand</span></div></article>)}</div>
      <div className="demo-footnote"><Leaf size={14} /> Showing a sample of your product catalogue</div>
    </>
  );
}

function SalesPage({ query, setQuery }: { query: string; setQuery: (query: string) => void }) {
  const [selectedDate, setSelectedDate] = useState(() => formatDateInputValue());
  const [dailySales, setDailySales] = useState<DailySalesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getDailySales(selectedDate)
      .then((result) => {
        if (!active) return;
        setDailySales(result);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Could not load daily sales.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const visibleSales: DailySale[] = useMemo(
    () =>
      (dailySales?.sales ?? []).filter((sale) =>
        `${sale.product} ${sale.category}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [dailySales, query],
  );
  const metrics = dailySales?.metrics;
  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount);

  return (
    <>
      <PageIntro
        eyebrow="THE LITTLE MOMENTS ADD UP"
        title="Sales history"
        description="Choose a date to review recorded daily sales by product."
        action={
          <label className="outline-button date-picker-button">
            <CalendarDays size={15} />
            <span>{formatCalendarDate(selectedDate)}</span>
            <ChevronDown size={14} />
            <input
              type="date"
              aria-label="Select sales date"
              value={selectedDate}
              min={dailySales?.date_range.available_from}
              max={formatDateInputValue()}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </label>
        }
      />
      {dailySales && (
        <p className="sales-data-note">
          Historical dataset: {formatCalendarDate(dailySales.date_range.available_from)} – {formatCalendarDate(dailySales.date_range.available_to)}. Daily product totals; individual transaction details are not available.
        </p>
      )}
      <div className="stats-grid compact-stats">
        <StatCard title="Daily revenue" value={formatCurrency(metrics?.total_revenue ?? 0)} unit="" change={loading ? "Loading" : "Selected date"} positive icon={<ShoppingBasket size={18} />} tint="lime" caption="sum of recorded product sales" />
        <StatCard title="Units sold" value={String(metrics?.units_sold ?? 0)} unit="units" change={loading ? "Loading" : "Selected date"} positive icon={<PackageCheck size={18} />} tint="mint" caption="across recorded products" />
        <StatCard title="Average per unit" value={formatCurrency(metrics?.average_unit_revenue ?? 0)} unit="" change={loading ? "Loading" : "Selected date"} positive icon={<TrendingUp size={18} />} tint="peach" caption="revenue per sold unit" />
        <StatCard title="Products sold" value={String(metrics?.products_sold ?? 0)} unit="products" change={loading ? "Loading" : "Selected date"} positive icon={<Sprout size={18} />} tint="lavender" caption="with recorded sales" />
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar"><div><span className="panel-kicker">DAILY SALES · {formatCalendarDate(selectedDate).toUpperCase()}</span><h3>Product sales <span className="count-badge">{visibleSales.length}</span></h3></div><div className="table-tools"><SearchBox query={query} setQuery={setQuery} placeholder="Search sales..." /></div></div>
        {error ? (
          <div className="empty-state" role="alert">{error}</div>
        ) : loading ? (
          <div className="empty-state" role="status">Loading daily sales…</div>
        ) : (
          <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>QUANTITY SOLD</th><th>UNIT PRICE</th><th>REVENUE</th></tr></thead><tbody>{visibleSales.map((sale) => <tr key={sale.product_id}><td><strong>{sale.product}</strong></td><td><span className="category-tag">{sale.category}</span></td><td>{sale.quantity} units</td><td>{formatCurrency(sale.unit_price)}</td><td><strong>{formatCurrency(sale.revenue)}</strong></td></tr>)}</tbody></table>{visibleSales.length === 0 && <div className="empty-state">{query ? "No sales match that search." : "No recorded sales for this date."}</div>}</div>
        )}
      </section>
    </>
  );
}

function ModelsPage() {
  return (
    <>
      <PageIntro eyebrow="A TRANSPARENT LOOK UNDER THE HOOD" title="Model health" description="How your helpful little forecasting models are doing." action={<span className="model-tag"><i className="healthy-dot" /> Last trained {formatCalendarDate()}</span>} />
      <div className="model-summary"><div className="model-summary-icon"><Sparkles size={19} /></div><div><strong>Your models are ready to help</strong><span>Models were trained on the provided sample datasets. Scores show held-out results, not a promise of future performance.</span></div><span className="model-summary-count">3 <small>ready</small></span></div>
      <section className="panel table-panel">
        <div className="table-toolbar"><div><span className="panel-kicker">MODEL SCORECARD</span><h3>Performance at a glance</h3></div><span className="sample-data-label"><i /> Sample dataset</span></div>
        <div className="table-scroll"><table><thead><tr><th>MODEL</th><th>TYPE</th><th>HOLDOUT SCORE</th><th>STATUS</th><th>NOTES</th><th /></tr></thead><tbody>{modelRows.map((model) => <tr key={model.name}><td><strong>{model.name}</strong></td><td className="muted">{model.type}</td><td><strong>{model.score}</strong><small className="table-subtext">{model.metric}</small></td><td><span className={`status-pill ${model.status === "Healthy" ? "status-healthy" : model.status === "Simulated" ? "status-risk" : "status-urgent"}`}><i />{model.status}</span></td><td className="muted">{model.note}</td><td><button className="row-arrow" aria-label={`Details for ${model.name}`}><ArrowRight size={16} /></button></td></tr>)}</tbody></table></div>
      </section>
      <section className="soft-note"><CircleHelp size={18} /><span><strong>A note on accuracy</strong> The food waste dataset is sparse and the model selected a zero-waste baseline. Discount scenarios are simulated and don’t show real customer price response.</span></section>
    </>
  );
}

function AccountPage({
  mode,
  setMode,
  serviceError,
  onAuthenticated,
}: {
  mode: AccountMode;
  setMode: (mode: AccountMode) => void;
  serviceError: string;
  onAuthenticated: (user: AuthUser) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isCreating = mode === "create";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get("password") ?? "");
    const confirmation = String(values.get("confirmPassword") ?? "");
    const username = String(values.get("username") ?? "");
    const email = String(values.get("email") ?? "").trim();

    if (isCreating && !/^[A-Za-z0-9._-]{3,24}$/.test(username)) {
      setFormMessage("Use 3–24 letters, numbers, periods, underscores, or hyphens for your username.");
      setFormError(true);
      return;
    }

    if (isCreating && password !== confirmation) {
      setFormMessage("Those passwords don’t match yet. Please check and try again.");
      setFormError(true);
      return;
    }

    setSubmitting(true);
    setFormMessage("");
    setFormError(false);
    try {
      const user = isCreating
        ? await registerAccount({ email, username, password })
        : await signIn({ email, password });
      onAuthenticated(user);
      setFormMessage(
        isCreating
          ? `Your account is ready, ${user.username}. You’re now signed in.`
          : `Welcome back, ${user.username}. You’re now signed in.`,
      );
      form.reset();
      setShowPassword(false);
      setShowConfirmation(false);
    } catch (error) {
      const message =
        error instanceof TypeError
          ? "The authentication API is unreachable. Start the WasteWise backend and try again."
          : error instanceof Error
            ? error.message
            : "Authentication failed. Please try again.";
      setFormMessage(message);
      setFormError(true);
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(nextMode: AccountMode) {
    setMode(nextMode);
    setFormMessage("");
    setFormError(false);
    setShowPassword(false);
    setShowConfirmation(false);
  }

  return (
    <>
      <PageIntro
        eyebrow="A FRESH START"
        title={isCreating ? "Join the good-food movement." : "Welcome back."}
        description={
          isCreating
            ? "Create your WasteWise account and help every good thing go further."
            : "Sign in to pick up where your store left off."
        }
      />
      <section className="account-layout">
        <div className="account-visual">
          <img src="/images/market-produce.jpg" alt="Fresh colorful vegetables at a market" />
          <div className="account-visual-shade" />
          <div className="account-visual-copy">
            <span className="account-photo-tag"><Sprout size={13} /> A LITTLE GOOD GOES A LONG WAY</span>
            <h3>More fresh food.<br />Less left behind.</h3>
            <p>Bring your team together around a brighter, more thoughtful way to manage food.</p>
            <div className="account-visual-footer"><span><Check size={14} /> One simple step at a time</span><span><Leaf size={14} /> WasteWise</span></div>
          </div>
          <div className="account-photo-stamp"><Recycle size={22} /><span>GROW<br />GOOD</span></div>
        </div>
        <div className="account-card">
          <div className="account-card-heading">
            <span className="account-card-icon">{isCreating ? <UserRoundPlus size={19} /> : <UserRound size={19} />}</span>
            <div>
              <span className="panel-kicker">WELCOME TO WASTEWISE</span>
              <h3>{isCreating ? "Create your account" : "Sign in to your account"}</h3>
              <p>{isCreating ? "It only takes a moment to get started." : "Your fresher shelves are waiting."}</p>
            </div>
          </div>

          {serviceError && !formMessage && (
            <div className="account-message error" role="alert">
              <CircleHelp size={16} />
              <span>The authentication service is unavailable ({serviceError}). Start the WasteWise backend and try again.</span>
            </div>
          )}

          {formMessage && (
            <div className={`account-message${formError ? " error" : ""}`} role={formError ? "alert" : "status"}>
              {formError ? <CircleHelp size={16} /> : <Check size={16} />}
              <span>{formMessage}</span>
            </div>
          )}

          <form key={mode} className="account-form" onSubmit={handleSubmit}>
            <label className="account-field" htmlFor="account-email">
              <span>Email address</span>
              <span className="account-input-wrap"><Mail size={16} /><input id="account-email" name="email" type="email" placeholder="you@yourstore.com" autoComplete="email" required /></span>
            </label>

            {isCreating && (
              <label className="account-field" htmlFor="account-username">
                <span>Username</span>
                <span className="account-input-wrap"><UserRound size={16} /><input id="account-username" name="username" type="text" placeholder="Choose a username" autoComplete="username" minLength={3} maxLength={24} required /></span>
                <small>3–24 characters; letters, numbers, . _ or -</small>
              </label>
            )}

            <label className="account-field" htmlFor="account-password">
              <span>Password</span>
              <span className="account-input-wrap"><LockKeyhole size={16} /><input id="account-password" name="password" type={showPassword ? "text" : "password"} placeholder={isCreating ? "Create a password" : "Enter your password"} autoComplete={isCreating ? "new-password" : "current-password"} minLength={8} required /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
              {isCreating && <small>Use at least 8 characters.</small>}
            </label>

            {isCreating && (
              <label className="account-field" htmlFor="account-confirm-password">
                <span>Confirm password</span>
                <span className="account-input-wrap"><KeyRound size={16} /><input id="account-confirm-password" name="confirmPassword" type={showConfirmation ? "text" : "password"} placeholder="Enter your password again" autoComplete="new-password" minLength={8} required /><button className="password-toggle" type="button" onClick={() => setShowConfirmation((visible) => !visible)} aria-label={showConfirmation ? "Hide confirmation password" : "Show confirmation password"}>{showConfirmation ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
              </label>
            )}

            {!isCreating && <button className="forgot-password" type="button" onClick={() => { setFormMessage("Password reset is not configured yet. Contact your WasteWise administrator."); setFormError(true); }}>Forgot password?</button>}

            <button className="account-submit" type="submit" disabled={submitting}>
              {submitting ? "Please wait…" : isCreating ? "Create my account" : "Sign in"}
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>

          <div className="account-switch">
            <span>{isCreating ? "Already have an account?" : "New to WasteWise?"}</span>
            <button type="button" onClick={() => switchMode(isCreating ? "sign-in" : "create")}>
              {isCreating ? "Sign in" : "Create an account"}
            </button>
          </div>
          <div className="account-demo-note"><ShieldAlert size={14} /><span>Passwords are sent to WasteWise over the auth API and stored as salted hashes.</span></div>
        </div>
      </section>
      <div className="auth-footnote"><Recycle size={14} /> Better food habits start with a small step.</div>
    </>
  );
}

export default App;