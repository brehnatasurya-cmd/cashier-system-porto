import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, type Category, type Dashboard, type Order, type Product, type ProductInput, rupiah, type User } from './api';

type Page = 'dashboard' | 'pos' | 'menu' | 'settings' | 'payment' | 'success';
type IconName = 'brand' | 'dashboard' | 'pos' | 'menu' | 'stock' | 'history' | 'report' | 'settings' | 'logout' | 'calendar' | 'bell' | 'person' | 'chevron' | 'arrow' | 'receipt' | 'warning' | 'search' | 'plus' | 'minus' | 'bag' | 'note' | 'back' | 'check' | 'print' | 'user' | 'lock' | 'eye' | 'cash' | 'qris' | 'card' | 'close';

const navItems: { id: Page | 'menu-admin' | 'stock-admin' | 'history-admin' | 'report-admin'; label: string; icon: IconName; ready: boolean }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', ready: true },
  { id: 'pos', label: 'Kasir / POS', icon: 'pos', ready: true },
  { id: 'menu', label: 'Manajemen Menu', icon: 'menu', ready: true },
  { id: 'stock-admin', label: 'Manajemen Stok', icon: 'stock', ready: false },
  { id: 'history-admin', label: 'Riwayat Transaksi', icon: 'history', ready: false },
  { id: 'report-admin', label: 'Laporan Penjualan', icon: 'report', ready: false },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<Page>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [category, setCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [orderType, setOrderType] = useState<Order['order_type']>('dine_in');
  const [tableNumber, setTableNumber] = useState('');
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [change, setChange] = useState(0);
  const [loginImageUrl, setLoginImageUrl] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const result = await api.dashboard();
    setDashboard(result.data);
  }, []);
  const loadProducts = useCallback(async (manage = false) => {
    const result = await api.products(manage ? '' : search, manage);
    setProducts(result.data);
    setCategories(result.categories);
  }, [search]);

  useEffect(() => {
    api.me().then(({ user: current }) => {
      setUser(current);
      return loadDashboard();
    }).catch(() => undefined).finally(() => setLoading(false));
  }, [loadDashboard]);

  useEffect(() => {
    api.loginSettings().then(({ image_url }) => setLoginImageUrl(image_url)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user && (page === 'pos' || page === 'menu')) loadProducts(page === 'menu').catch((cause: unknown) => setError(errorMessage(cause)));
  }, [user, page, loadProducts]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setNotice('');
    try { await action(); } catch (cause) { setError(errorMessage(cause)); }
  };
  const filteredProducts = useMemo(() => products.filter((product) => category === null || product.category_id === category), [products, category]);

  if (loading) return <div className="loading-screen" aria-live="polite">Memuat ruang kasir</div>;
  if (!user) return <Login imageUrl={loginImageUrl} onLogin={(nextUser) => {
    setUser(nextUser);
    loadDashboard().catch((cause: unknown) => setError(errorMessage(cause)));
  }} />;

  const addProduct = async (product: Product) => {
    let activeOrder = order;
    if (!activeOrder) {
      if (orderType === 'dine_in' && !tableNumber.trim()) throw new Error('Isi nomor meja sebelum menambahkan menu.');
      const created = await api.createOrder(orderType, orderType === 'dine_in' ? tableNumber.trim() : null);
      activeOrder = created.data;
    }
    const result = await api.addItem(activeOrder.id, product.id);
    setOrder(result.data);
  };
  const changeQuantity = async (item: Order['items'][number], quantity: number) => {
    if (!order) return;
    const result = quantity < 1
      ? await api.removeItem(order.id, item.id)
      : await api.quantity(order.id, item.id, quantity);
    setOrder(result.data);
  };
  const updateOrder = async (values: Partial<Pick<Order, 'order_type' | 'table_number' | 'note'>>) => {
    if (!order) return;
    const result = await api.updateOrder(order.id, values);
    setOrder(result.data);
  };
  const openPayment = () => {
    if (!order?.items.length) return;
    setReceived(String(order.total));
    setPage('payment');
  };
  const completePayment = async () => {
    if (!order) return;
    const result = await api.pay(order.id, method, Number(received));
    setOrder(result.data.order);
    setChange(result.data.change);
    setPage('success');
    await loadDashboard();
  };
  const signOut = () => run(async () => {
    await api.logout();
    setUser(null);
    setOrder(null);
    setPage('dashboard');
  });

  const heading = page === 'pos' ? 'Kasir / POS' : page === 'menu' ? 'Manajemen Menu' : page === 'settings' ? 'Pengaturan Dashboard' : page === 'payment' ? 'Pembayaran' : page === 'success' ? 'Transaksi selesai' : 'Dashboard';
  return <div className="app-shell">
    <Sidebar page={page} outletName={user.outlet.name} canManageSettings={user.role === 'admin'} onNavigate={setPage} onLogout={signOut} onSettings={() => setPage('settings')} />
    <main className="workspace">
      <Topbar heading={heading} user={user} onNotifications={() => setNotice('Tidak ada notifikasi baru.')} />
      {error && <Notice kind="error" onClose={() => setError('')}>{error}</Notice>}
      {notice && <Notice kind="success" onClose={() => setNotice('')}>{notice}</Notice>}
      {page === 'dashboard' && <DashboardPage data={dashboard} outletName={user.outlet.name} userName={user.name} onOpenPOS={() => setPage('pos')} />}
      {page === 'settings' && user.role === 'admin' && <LoginImageSettings currentImageUrl={loginImageUrl} onUpdated={setLoginImageUrl} />}
      {page === 'menu' && <MenuManagementPage
        products={products} categories={categories}
        onCreate={async (values) => { await api.createProduct(values); await loadProducts(true); setNotice('Menu berhasil ditambahkan.'); }}
        onUpdate={async (id, values) => { await api.updateProduct(id, values); await loadProducts(true); setNotice('Perubahan menu tersimpan.'); }}
        onDeactivate={async (id) => { await api.deactivateProduct(id); await loadProducts(true); setNotice('Menu dinonaktifkan dan tidak tampil di kasir.'); }}
        onCreateCategory={async (name) => { await api.createCategory(name); await loadProducts(true); setNotice('Kategori berhasil ditambahkan.'); }}
      />}
      {page === 'pos' && <PosPage
        products={filteredProducts} categories={categories} selectedCategory={category} onCategory={setCategory}
        search={search} onSearch={setSearch} order={order} orderType={orderType} tableNumber={tableNumber}
        onOrderType={setOrderType} onTableNumber={setTableNumber} onAdd={(product) => run(() => addProduct(product))}
        onQuantity={(item, quantity) => run(() => changeQuantity(item, quantity))}
        onOrderChange={(values) => run(() => updateOrder(values))}
        onNote={(note) => run(() => updateOrder({ note }))} onPayment={openPayment}
        onSaved={() => setNotice('Pesanan tersimpan.')}
      />}
      {page === 'payment' && order && <PaymentPage order={order} method={method} onMethod={setMethod} received={received} onReceived={setReceived} onBack={() => setPage('pos')} onConfirm={() => run(completePayment)} />}
      {page === 'success' && order && <SuccessPage order={order} change={change} onNew={() => { setOrder(null); setPage('pos'); }} />}
    </main>
  </div>;
}

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const shapes: Record<IconName, ReactNode> = {
    brand: <><path d="M4 7.5h16l-1.5 13h-13z"/><path d="M8 8V6a4 4 0 0 1 8 0v2M9 12v.01M15 12v.01"/></>,
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></>,
    pos: <><path d="M4 4h16v16H4zM8 8h8M8 12h3M8 16h2M15 12h1M15 16h1"/></>,
    menu: <><path d="M4 5h16M4 10h16M4 15h11M4 20h8"/></>,
    stock: <><path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/></>,
    history: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    report: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.3 1-1.4 2.4-1.6-.6a8 8 0 0 1-1.7 1l-.3 1.7h-2.8l-.3-1.7a8 8 0 0 1-1.7-1l-1.6.6L8 16.1l1.3-1a7 7 0 0 1 0-2L8 12.1l1.4-2.4 1.6.6a8 8 0 0 1 1.7-1l.3-1.7h2.8l.3 1.7a8 8 0 0 1 1.7 1l1.6-.6 1.4 2.4-1.3 1a7 7 0 0 1 0 1.9Z"/></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    person: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></>,
    chevron: <path d="m7 10 5 5 5-5"/>, arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    receipt: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h4"/></>,
    warning: <><path d="m12 3 10 18H2zM12 9v5M12 17h.01"/></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>, minus: <path d="M5 12h14"/>,
    bag: <><path d="M4 8h16l-1 13H5zM8 8V6a4 4 0 0 1 8 0v2"/></>,
    note: <><path d="M13 3H5v18h14V9zM13 3v6h6M8 13h8M8 17h6"/></>,
    back: <path d="M19 12H5m6 6-6-6 6-6"/>, check: <path d="m5 12 4 4L19 6"/>,
    print: <><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></>,
    user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></>, lock: <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
    cash: <><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.01M18 15h.01"/></>,
    qris: <><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2M19 18v3M14 21h2"/></>,
    card: <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M6 15h5"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>;
}

function Sidebar({ page, outletName, canManageSettings, onNavigate, onLogout, onSettings }: { page: Page; outletName: string; canManageSettings: boolean; onNavigate: (page: Page) => void; onLogout: () => void; onSettings: () => void }) {
  const activePage = page === 'payment' || page === 'success' ? 'pos' : page;
  return <aside className="sidebar">
    <a className="brand" href="#dashboard" onClick={(event) => { event.preventDefault(); onNavigate('dashboard'); }}>
      <span className="brand-mark"><Icon name="brand" size={21} /></span><span><b>Cashier System</b><small>RUANG KASIR</small></span>
    </a>
    <div className="outlet"><span className="online-dot"/><span><b>{outletName}</b><small>Outlet utama</small></span></div>
    <p className="nav-label">WORKSPACE</p>
    <nav aria-label="Navigasi utama">{navItems.map((item) => <button key={item.id} disabled={!item.ready} title={!item.ready ? 'Belum tersedia' : undefined} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => { if (item.id === 'dashboard' || item.id === 'pos' || item.id === 'menu') onNavigate(item.id); }}><Icon name={item.icon} size={18}/>{item.label}</button>)}</nav>
    <div className="side-bottom">{canManageSettings && <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} aria-current={page === 'settings' ? 'page' : undefined} onClick={onSettings}><Icon name="settings"/>Pengaturan</button>}<button className="nav-item logout-item" onClick={onLogout}><Icon name="logout"/>Logout</button></div>
  </aside>;
}

function Topbar({ heading, user, onNotifications }: { heading: string; user: User; onNotifications: () => void }) {
  const now = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date());
  return <header className="topbar"><div className="breadcrumb"><span>Workspace</span><i>/</i><b>{heading}</b></div><div className="top-actions"><span className="date"><Icon name="calendar" size={16}/>{now} WIB</span><button className="icon-button" aria-label="Notifikasi" onClick={onNotifications}><Icon name="bell" size={18}/></button><div className="profile-avatar"><Icon name="person" size={19}/></div><div className="user-name">{user.name}<small>Kasir</small></div><Icon name="chevron" size={15}/></div></header>;
}

function Notice({ kind, children, onClose }: { kind: 'error' | 'success'; children: ReactNode; onClose: () => void }) {
  return <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}<button onClick={onClose} aria-label="Tutup pesan"><Icon name="close" size={16}/></button></div>;
}

function Login({ imageUrl, onLogin }: { imageUrl: string | null; onLogin: (user: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api.login(username, password); onLogin(result.user); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <main className="login-layout">
    <section className="login-brand-panel" style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}><div className="login-logo"><span className="brand-mark"><Icon name="brand" size={23}/></span><span><b>Cashier System</b><small>POINT OF SALE</small></span></div><div className="brand-copy"><p>RUANG KERJA KASIR</p><h1>Layanan lancar.<br/>Transaksi rapi.</h1><span>Kelola pesanan, pembayaran, dan stok dari satu tempat.</span><footer><span>UNTUK RESTORAN &amp; KEDAI KOPI</span><span>01 / CASHIER SYSTEM</span></footer></div></section>
    <section className="login-form-panel"><form onSubmit={submit}><span className="eyebrow">AKSES KASIR</span><h2>Masuk ke akun</h2><p>Gunakan akun kasir untuk memulai shift Anda.</p>
      <label>Username<div className="login-input"><Icon name="user" size={18}/><input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username"/></div></label>
      <label>Password<div className="login-input"><Icon name="lock" size={18}/><input autoComplete="current-password" required type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password"/><button type="button" className="show-password" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowPassword(!showPassword)}><Icon name="eye" size={18}/></button></div></label>
      {error && <div className="login-error" role="alert">{error}</div>}<button className="primary full login-submit" disabled={busy}>{busy ? 'Memeriksa…' : <>Login <Icon name="arrow" size={18}/></>}</button><div className="help">Tidak bisa masuk? <span>Hubungi administrator</span></div>
    </form></section>
  </main>;
}

function LoginImageSettings({ currentImageUrl, onUpdated }: { currentImageUrl: string | null; onUpdated: (url: string | null) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!image) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(image);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.updateLoginImage(image, removeImage);
      onUpdated(result.image_url);
      setImage(null);
      setRemoveImage(false);
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Foto halaman login berhasil diperbarui.');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const displayedImage = image ? previewUrl : removeImage ? null : currentImageUrl;

  return <section className="page-content settings-page">
    <div className="page-heading"><div><h1>Pengaturan Dashboard</h1><p>Atur foto yang tampil di sisi kiri halaman login kasir.</p></div></div>
    {error && <div className="menu-form-error" role="alert">{error}</div>}
    {notice && <div className="settings-success" role="status">{notice}</div>}
    <section className="panel login-image-settings">
      <div className="panel-heading"><div><h2>Foto halaman login</h2><p>Unggah gambar dari perangkat. Foto ini terlihat sebelum pengguna masuk.</p></div></div>
      <form onSubmit={submit}>
        <div className="login-image-preview" aria-live="polite">
          {displayedImage ? <img src={displayedImage} alt={image ? `Pratinjau ${image.name}` : 'Foto halaman login saat ini'} /> : <div className="login-image-empty">Tampilan gradasi bawaan digunakan</div>}
        </div>
        <label className="menu-field login-image-picker" htmlFor="login-image-file">Pilih foto <span className="field-hint">JPG, PNG, atau WebP · maksimal 5 MB.</span>
          <input ref={fileInput} id="login-image-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { setImage(event.target.files?.[0] ?? null); setRemoveImage(false); }} />
        </label>
        <div className="login-image-actions">
          {removeImage ? <button type="button" className="outline" onClick={() => setRemoveImage(false)}>Batalkan penghapusan</button> : (image || currentImageUrl) && <button type="button" className="outline" onClick={() => { if (image) { setImage(null); if (fileInput.current) fileInput.current.value = ''; } else setRemoveImage(true); }}>{image ? 'Batalkan pilihan' : 'Hapus foto'}</button>}
          <button className="primary" disabled={busy || (!image && !removeImage)}>{busy ? 'Menyimpan…' : 'Simpan foto'}</button>
        </div>
      </form>
    </section>
  </section>;
}

function DashboardPage({ data, outletName, userName, onOpenPOS }: { data: Dashboard | null; outletName: string; userName: string; onOpenPOS: () => void }) {
  const cards: { label: string; value: string; foot: string; icon: IconName; tone: string }[] = [
    { label: 'Penjualan hari ini', value: rupiah(data?.sales_today ?? 0), foot: 'Dari transaksi lunas', icon: 'cash', tone: 'mint' },
    { label: 'Total transaksi', value: String(data?.paid_transactions ?? 0), foot: 'Selesai hari ini', icon: 'receipt', tone: 'peach' },
    { label: 'Menu tersedia', value: String(data?.available_products ?? 0), foot: 'Dengan stok tersedia', icon: 'stock', tone: 'mint' },
    { label: 'Stok menipis', value: String(data?.low_stock_products ?? 0), foot: 'Sisa ≤ 5 porsi', icon: 'warning', tone: 'rose' },
  ];
  const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(new Date());
  return <section className="page-content"><div className="page-heading"><div><h1>Dashboard</h1><p>Ringkasan operasional {outletName}.</p></div><span className="date-chip"><Icon name="calendar" size={16}/>Hari ini, {date}</span></div>
    <section className="shift-banner"><div><small><i/>RUANG KERJA KASIR</small><h2>Selamat datang, {userName.split(' ')[0]}.</h2><p>Kelola pesanan dan ringkasan outlet Anda di sini.</p></div><button className="secondary" onClick={onOpenPOS}>Buka kasir<Icon name="arrow" size={18}/></button></section>
    <div className="metric-grid">{cards.map((card) => <article className="metric" key={card.label}><div className="metric-label">{card.label}<span className={`metric-icon ${card.tone}`}><Icon name={card.icon} size={17}/></span></div><strong>{card.value}</strong><small>{card.foot}</small></article>)}</div>
    <div className="dashboard-lower"><section className="panel transactions"><div className="panel-heading"><div><h2>Transaksi terbaru</h2><p>Aktivitas penjualan pada shift saat ini.</p></div><span className="recent-tag">{data?.recent_transactions.length ?? 0} transaksi terbaru</span></div>
      {data?.recent_transactions.length ? <div className="table-wrap"><table><thead><tr><th>ID TRANSAKSI</th><th>JENIS PESANAN</th><th>WAKTU</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{data.recent_transactions.map((transaction) => <tr key={transaction.number}><td>{transaction.number}</td><td>{transaction.order_type === 'dine_in' ? 'Makan di tempat' : 'Bawa pulang'}</td><td>{transaction.created_at}</td><td>{rupiah(transaction.total)}</td><td><span className="status">{transaction.status}</span></td></tr>)}</tbody></table></div> : <EmptyState title="Belum ada transaksi" detail="Transaksi selesai akan tampil di sini."/>}
    </section><section className="panel stock-panel"><div className="panel-heading"><div><h2>Perlu perhatian</h2><p>Menu dengan stok menipis.</p></div></div>{data?.low_stock.length ? data.low_stock.map((product) => <div className="stock-row" key={product.id}><b>{product.name}</b><span>{product.stock} tersisa</span></div>) : <EmptyState title="Stok aman" detail="Peringatan stok akan tampil di sini."/>}</section></div>
  </section>;
}

function emptyProductDraft(): ProductInput {
  return { name: '', category_id: null, price: 0, stock: 0, low_stock_threshold: 5, image: null, remove_image: false, is_available: true };
}

function MenuManagementPage({ products, categories, onCreate, onUpdate, onDeactivate, onCreateCategory }: {
  products: Product[]; categories: Category[];
  onCreate: (values: ProductInput) => Promise<void>;
  onUpdate: (id: number, values: ProductInput) => Promise<void>;
  onDeactivate: (id: number) => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<Product | null>(null);
  const [draft, setDraft] = useState<ProductInput>(emptyProductDraft());
  const [categoryName, setCategoryName] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const imageInput = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const visibleProducts = products.filter((product) => product.name.toLocaleLowerCase('id').includes(query.trim().toLocaleLowerCase('id')));

  useEffect(() => {
    if (!draft.image) { setImagePreview(null); return; }
    const preview = URL.createObjectURL(draft.image);
    setImagePreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [draft.image]);

  const startCreate = () => { setEditing(null); setDraft(emptyProductDraft()); setFormError(''); if (imageInput.current) imageInput.current.value = ''; };
  const startEdit = (product: Product) => {
    setEditing(product);
    setDraft({ name: product.name, category_id: product.category_id, price: product.price, stock: product.stock, low_stock_threshold: product.low_stock_threshold, image: null, remove_image: false, is_available: product.is_available });
    setFormError('');
    if (imageInput.current) imageInput.current.value = '';
    document.getElementById('menu-form-heading')?.scrollIntoView({ block: 'start' });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setFormError('');
    try {
      const values = { ...draft, name: draft.name.trim() };
      if (editing) await onUpdate(editing.id, values);
      else await onCreate(values);
      startCreate();
    } catch (cause) { setFormError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  const addCategory = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setFormError('');
    try { await onCreateCategory(categoryName.trim()); setCategoryName(''); }
    catch (cause) { setFormError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  const deactivate = async (product: Product) => {
    if (!window.confirm(`Nonaktifkan “${product.name}”? Produk ini tetap tersimpan di transaksi lama.`)) return;
    setBusy(true); setFormError('');
    try { await onDeactivate(product.id); }
    catch (cause) { setFormError(errorMessage(cause)); }
    finally { setBusy(false); }
  };

  return <section className="page-content menu-page">
    <div className="page-heading"><div><h1>Manajemen Menu</h1><p>Tambahkan menu dan atur harga, kategori, serta stok dari halaman ini.</p></div><button className="primary menu-add-button" onClick={startCreate}><Icon name="plus" size={17}/>Menu baru</button></div>
    {formError && <div className="menu-form-error" role="alert">{formError}</div>}
    <div className="menu-admin-layout">
      <section className="panel menu-editor">
        <div className="panel-heading"><div><h2 id="menu-form-heading">{editing ? 'Ubah menu' : 'Tambah menu'}</h2><p>{editing ? 'Perbarui informasi menu outlet.' : 'Isi informasi menu untuk ditampilkan di kasir.'}</p></div>{editing && <button className="outline menu-cancel" type="button" onClick={startCreate}>Batal edit</button>}</div>
        <form className="menu-form" onSubmit={submit}>
          <label className="menu-field menu-field-wide">Nama menu<input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Contoh: Nasi goreng" /></label>
          <label className="menu-field">Kategori<select value={draft.category_id ?? ''} onChange={(event) => setDraft({ ...draft, category_id: event.target.value ? Number(event.target.value) : null })}><option value="">Tanpa kategori</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="menu-field">Harga (rupiah)<input required type="number" min="0" max="9007199254740991" step="1" value={draft.price} onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })} /></label>
          <label className="menu-field">Stok awal<input required type="number" min="0" max="4294967295" step="1" value={draft.stock} onChange={(event) => setDraft({ ...draft, stock: Number(event.target.value) })} /></label>
          <label className="menu-field">Batas stok menipis<input required type="number" min="0" max="4294967295" step="1" value={draft.low_stock_threshold} onChange={(event) => setDraft({ ...draft, low_stock_threshold: Number(event.target.value) })} /></label>
          <div className="menu-field menu-field-wide">
            <label htmlFor="product-image">Foto menu <span className="field-hint">JPG, PNG, atau WebP · maksimal 5 MB.</span></label>
            <input ref={imageInput} id="product-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setDraft({ ...draft, image: event.target.files?.[0] ?? null, remove_image: false })} />
            {draft.remove_image && <div className="image-upload-note" role="status">Foto saat ini akan dihapus saat disimpan.<button type="button" className="outline" onClick={() => setDraft({ ...draft, remove_image: false })}>Batalkan</button></div>}
            {!draft.remove_image && (imagePreview || editing?.image_url) && <div className="image-upload-preview"><img src={imagePreview ?? editing?.image_url ?? ''} alt={draft.image ? 'Pratinjau foto menu baru' : `Foto ${editing?.name ?? 'menu'}`} /><span>{draft.image ? draft.image.name : 'Foto saat ini'}</span><button type="button" className="outline" onClick={() => { if (draft.image) { setDraft({ ...draft, image: null }); if (imageInput.current) imageInput.current.value = ''; } else setDraft({ ...draft, remove_image: true }); }}>{draft.image ? 'Batalkan pilihan' : 'Hapus foto'}</button></div>}
          </div>
          <label className="menu-availability"><input type="checkbox" checked={draft.is_available} onChange={(event) => setDraft({ ...draft, is_available: event.target.checked })} />Tampilkan menu di kasir</label>
          <button className="primary menu-save" disabled={busy}>{busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Tambahkan menu'}</button>
        </form>
        <form className="category-create" onSubmit={addCategory}><label className="menu-field">Kategori baru<input required maxLength={80} value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Contoh: Minuman" /></label><button className="outline" disabled={busy}>Tambah kategori</button></form>
      </section>
      <section className="panel menu-list-panel">
        <div className="panel-heading menu-list-heading"><div><h2>Daftar menu</h2><p>{products.length} menu tersimpan, termasuk yang dinonaktifkan.</p></div><label className="menu-search">Cari menu<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nama menu" /></label></div>
        {visibleProducts.length ? <div className="table-wrap"><table className="menu-table"><thead><tr><th>MENU</th><th>KATEGORI</th><th>HARGA</th><th>STOK</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>{visibleProducts.map((product) => <tr key={product.id}><td>{product.name}</td><td>{product.category?.name ?? 'Tanpa kategori'}</td><td>{rupiah(product.price)}</td><td>{product.stock}</td><td><span className={`menu-status ${product.is_available ? 'available' : 'inactive'}`}>{product.is_available ? 'Aktif' : 'Nonaktif'}</span></td><td><div className="menu-actions"><button className="outline" disabled={busy} onClick={() => startEdit(product)}>Ubah</button>{product.is_available && <button className="menu-deactivate" disabled={busy} onClick={() => deactivate(product)}>Nonaktifkan</button>}</div></td></tr>)}</tbody></table></div> : <EmptyState title={query ? 'Menu tidak ditemukan' : 'Belum ada menu'} detail={query ? 'Coba cari dengan nama lain.' : 'Tambahkan menu melalui formulir untuk mulai mengisi katalog outlet.'} />}
      </section>
    </div>
  </section>;
}

type OrderValues = Partial<Pick<Order, 'order_type' | 'table_number'>>;
function PosPage({ products, categories, selectedCategory, onCategory, search, onSearch, order, orderType, tableNumber, onOrderType, onTableNumber, onAdd, onQuantity, onOrderChange, onNote, onPayment, onSaved }: {
  products: Product[]; categories: { id: number; name: string }[]; selectedCategory: number | null; onCategory: (id: number | null) => void;
  search: string; onSearch: (value: string) => void; order: Order | null; orderType: Order['order_type']; tableNumber: string;
  onOrderType: (type: Order['order_type']) => void; onTableNumber: (value: string) => void; onAdd: (product: Product) => void;
  onQuantity: (item: Order['items'][number], quantity: number) => void; onOrderChange: (values: OrderValues) => void;
  onNote: (note: string) => void; onPayment: () => void; onSaved: () => void;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return <section className="pos-layout"><div className="catalog"><div className="page-heading"><div><h1>Kasir / Point of Sale</h1><p>Pilih menu untuk memulai atau melanjutkan pesanan.</p></div></div>
    <label className="search-box"><Icon name="search" size={19}/><input ref={searchRef} value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Cari nama menu…"/><kbd>Ctrl K</kbd></label>
    <div className="category-row"><button className={selectedCategory === null ? 'selected' : ''} onClick={() => onCategory(null)}>Semua menu</button>{categories.map((item) => <button className={selectedCategory === item.id ? 'selected' : ''} key={item.id} onClick={() => onCategory(item.id)}>{item.name}</button>)}</div>
    <div className="list-heading"><h2>Daftar menu</h2><span>{products.length} menu tersedia</span></div>
    {products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} onAdd={onAdd}/>)}</div> : <EmptyState title={search ? 'Menu tidak ditemukan' : 'Belum ada menu'} detail={search ? 'Coba kata kunci lain.' : 'Menu outlet akan muncul di sini setelah ditambahkan.'}/>}
  </div><OrderPanel order={order} orderType={orderType} tableNumber={tableNumber} onOrderType={onOrderType} onTableNumber={onTableNumber} onQuantity={onQuantity} onOrderChange={onOrderChange} onNote={onNote} onPayment={onPayment} onSaved={onSaved}/></section>;
}

function ProductCard({ product, onAdd }: { product: Product; onAdd: (product: Product) => void }) {
  return <article className="product-card"><div className="product-image">{product.image_url ? <img src={product.image_url} alt={product.name} loading="lazy"/> : <span className="product-image-empty"><Icon name="menu" size={24}/></span>}</div><div className="product-info"><small>{product.category?.name ?? 'Menu'}</small><h3>{product.name}</h3><div className="product-bottom"><div><b>{rupiah(product.price)}</b><small>Stok: {product.stock}</small></div><button aria-label={`Tambah ${product.name}`} disabled={!product.is_available || product.stock < 1} onClick={() => onAdd(product)}><Icon name="plus" size={19}/></button></div></div></article>;
}

function OrderPanel({ order, orderType, tableNumber, onOrderType, onTableNumber, onQuantity, onOrderChange, onNote, onPayment, onSaved }: {
  order: Order | null; orderType: Order['order_type']; tableNumber: string; onOrderType: (type: Order['order_type']) => void; onTableNumber: (value: string) => void;
  onQuantity: (item: Order['items'][number], quantity: number) => void; onOrderChange: (values: OrderValues) => void;
  onNote: (note: string) => void; onPayment: () => void; onSaved: () => void;
}) {
  const [note, setNote] = useState(order?.note ?? '');
  useEffect(() => setNote(order?.note ?? ''), [order?.id, order?.note]);
  const type = order?.order_type ?? orderType;
  const table = order?.table_number ?? tableNumber;
  const quantity = order?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  return <aside className="order-panel"><div className="order-title"><h2><Icon name="bag" size={20}/>Pesanan</h2><span>{order?.number ?? 'Pesanan baru'}</span></div>
    <div className="order-controls"><select aria-label="Jenis pesanan" value={type} onChange={(event) => order ? onOrderChange({ order_type: event.target.value as Order['order_type'] }) : onOrderType(event.target.value as Order['order_type'])}><option value="dine_in">Makan di tempat</option><option value="takeaway">Bawa pulang</option></select>{type === 'dine_in' && <input aria-label="Nomor meja" placeholder="Meja" value={table} onChange={(event) => onTableNumber(event.target.value)} onBlur={() => order && onOrderChange({ table_number: table })}/>}</div>
    <div className="order-items">{order?.items.length ? order.items.map((item) => <div className="order-item" key={item.id}><div className="order-item-top"><b>{item.name}</b><b>{rupiah(item.line_total)}</b></div><div className="order-item-bottom"><span>{rupiah(item.unit_price)} / porsi</span><div className="quantity"><button aria-label={`Kurangi ${item.name}`} onClick={() => onQuantity(item, item.quantity - 1)}><Icon name="minus" size={13}/></button><span>{item.quantity}</span><button aria-label={`Tambah ${item.name}`} onClick={() => onQuantity(item, item.quantity + 1)}><Icon name="plus" size={13}/></button></div></div></div>) : <EmptyState title="Belum ada item" detail="Pilih menu untuk menambah item."/>}</div>
    <label className="note-input"><Icon name="note" size={16}/><input placeholder="Tambah catatan pesanan" value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => onNote(note)}/></label>
    <div className="totals"><div><span>Subtotal ({quantity} item)</span><b>{rupiah(order?.subtotal ?? 0)}</b></div><div><span>Pajak (10%)</span><b>{rupiah(order?.tax ?? 0)}</b></div><hr/><div className="total"><strong>Total</strong><strong>{rupiah(order?.total ?? 0)}</strong></div><button className="primary full" disabled={!order?.items.length} onClick={onPayment}>Lanjut pembayaran<Icon name="arrow" size={17}/></button><button className="outline full" disabled={!order?.items.length} onClick={onSaved}><Icon name="receipt" size={16}/>Simpan pesanan</button></div>
  </aside>;
}

function PaymentPage({ order, method, onMethod, received, onReceived, onBack, onConfirm }: { order: Order; method: string; onMethod: (method: string) => void; received: string; onReceived: (value: string) => void; onBack: () => void; onConfirm: () => void }) {
  const amount = Number(received || 0);
  const change = Math.max(0, amount - order.total);
  const methods: { id: string; label: string; icon: IconName }[] = [{ id: 'cash', label: 'Tunai', icon: 'cash' }, { id: 'qris', label: 'QRIS', icon: 'qris' }, { id: 'debit', label: 'Kartu debit', icon: 'card' }];
  return <section className="page-content checkout-content"><button className="back-button" onClick={onBack}><Icon name="back" size={16}/>Kembali ke pesanan</button><div className="page-heading"><div><h1>Pembayaran</h1><p>Periksa ringkasan pesanan, lalu pilih metode pembayaran.</p></div></div>
    <div className="step-row"><span>01&nbsp; Pesanan</span><b>02&nbsp; Pembayaran</b><span>03&nbsp; Selesai</span></div><div className="payment-layout"><section className="panel payment-form"><h2>Metode pembayaran</h2><p>Pilih cara pelanggan akan membayar.</p><div className="method-grid">{methods.map((item) => <button className={method === item.id ? 'chosen' : ''} key={item.id} onClick={() => onMethod(item.id)}><Icon name={item.icon} size={20}/><b>{item.label}</b></button>)}</div>
      {method === 'cash' && <><label className="received-label">Uang diterima<div className="money-field"><span>Rp</span><input inputMode="numeric" value={received} onChange={(event) => onReceived(event.target.value.replace(/\D/g, ''))}/></div></label><div className="quick-amounts">{[order.total, 50000, 100000].map((value) => <button key={value} onClick={() => onReceived(String(value))}>{rupiah(value)}</button>)}</div><div className="change-box"><div><b>Kembalian</b><small>Uang diterima dikurangi total</small></div><strong>{rupiah(change)}</strong></div></>}
      <button className="primary full confirm-payment" disabled={method === 'cash' && amount < order.total} onClick={onConfirm}>Konfirmasi pembayaran<Icon name="arrow" size={17}/></button>
    </section><BillSummary order={order}/></div>
  </section>;
}

function BillSummary({ order }: { order: Order }) {
  return <aside className="panel bill-summary"><h2>Ringkasan pesanan</h2><div className="bill-items">{order.items.map((item) => <div className="bill-item" key={item.id}><span>{item.quantity} × {item.name}</span><b>{rupiah(item.line_total)}</b></div>)}</div><div className="bill-row"><span>Subtotal</span><b>{rupiah(order.subtotal)}</b></div><div className="bill-row"><span>Pajak (10%)</span><b>{rupiah(order.tax)}</b></div><hr/><div className="bill-total"><span>Total pembayaran</span><strong>{rupiah(order.total)}</strong></div><span className="bill-number">{order.number}</span></aside>;
}

function SuccessPage({ order, change, onNew }: { order: Order; change: number; onNew: () => void }) {
  return <section className="page-content checkout-content"><div className="page-heading"><div><h1>Transaksi selesai</h1><p>Pembayaran sudah diterima. Periksa rincian sebelum menyerahkan struk.</p></div></div><div className="success-layout"><section className="panel success-card"><span className="success-check"><Icon name="check" size={26}/></span><h2>Pembayaran berhasil</h2><p>Transaksi {order.number} telah selesai.</p><div className="change-box"><div><b>Kembalian</b><small>Serahkan kepada pelanggan</small></div><strong>{rupiah(change)}</strong></div><button className="primary full" onClick={() => window.print()}><Icon name="print" size={17}/>Cetak struk</button><button className="outline full" onClick={onNew}>Buat pesanan baru<Icon name="arrow" size={17}/></button></section>
      <section className="panel receipt"><div className="receipt-head"><span className="brand-mark"><Icon name="brand" size={20}/></span><h2>Struk pembayaran</h2><small>{order.number}</small></div>{order.items.map((item) => <div className="receipt-row" key={item.id}><div><b>{item.name}</b><small>{item.quantity} × {rupiah(item.unit_price)}</small></div><strong>{rupiah(item.line_total)}</strong></div>)}<hr/><div className="bill-row"><span>Subtotal</span><b>{rupiah(order.subtotal)}</b></div><div className="bill-row"><span>Pajak (10%)</span><b>{rupiah(order.tax)}</b></div><div className="bill-total"><span>Total</span><strong>{rupiah(order.total)}</strong></div></section></div></section>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><span><Icon name="receipt" size={21}/></span><b>{title}</b><p>{detail}</p></div>;
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Terjadi kesalahan. Coba lagi.';
}
