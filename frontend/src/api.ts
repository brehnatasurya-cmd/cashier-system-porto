export type User = { id: number; name: string; role: string; outlet: { id: number; name: string } };
export type Category = { id: number; name: string };
export type Product = { id: number; category_id: number | null; category?: Category; name: string; price: number; stock: number; low_stock_threshold: number; image_url: string | null; is_available: boolean };
export type ProductInput = { name: string; category_id: number | null; price: number; stock: number; low_stock_threshold: number; image: File | null; remove_image: boolean; is_available: boolean };
export type OrderItem = { id: number; product_id: number; name: string; quantity: number; unit_price: number; line_total: number };
export type Order = { id: number; number: string; status: 'open' | 'paid'; order_type: 'dine_in' | 'takeaway'; table_number: string | null; note: string | null; items: OrderItem[]; subtotal: number; tax: number; total: number };
export type Dashboard = { sales_today: number; paid_transactions: number; available_products: number; low_stock_products: number; recent_transactions: Array<{ number: string; order_type: string; created_at: string; total: number; status: string }>; low_stock: Array<Pick<Product, 'id' | 'name' | 'stock'>> };
export type LoginSettings = { image_url: string | null };

const API = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8000/api');
const API_ORIGIN = API.replace(/\/api\/?$/, '');

function cookie(name: string) {
  const entry = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
}

async function csrf() {
  const response = await fetch(`${API_ORIGIN}/sanctum/csrf-cookie`, { credentials: 'include' });
  if (!response.ok) throw new Error('Tidak dapat terhubung ke layanan login.');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = init.body instanceof FormData;
  const response = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: { Accept: 'application/json', ...(!isFormData ? { 'Content-Type': 'application/json' } : {}), ...(cookie('XSRF-TOKEN') ? { 'X-XSRF-TOKEN': cookie('XSRF-TOKEN') } : {}), ...init.headers },
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.message || 'Permintaan tidak dapat diproses.');
  return body as T;
}

function productForm(values: ProductInput) {
  const form = new FormData();
  form.append('name', values.name);
  form.append('category_id', values.category_id === null ? '' : String(values.category_id));
  form.append('price', String(values.price));
  form.append('stock', String(values.stock));
  form.append('low_stock_threshold', String(values.low_stock_threshold));
  form.append('is_available', values.is_available ? '1' : '0');
  form.append('remove_image', values.remove_image ? '1' : '0');
  if (values.image) form.append('image', values.image);
  return form;
}

export const api = {
  loginSettings: () => request<LoginSettings>('/login-settings'),
  updateLoginImage: (image: File | null, removeImage: boolean) => {
    const body = new FormData();
    body.append('remove_image', removeImage ? '1' : '0');
    if (image) body.append('image', image);
    return request<LoginSettings>('/settings/login-image', { method: 'POST', body });
  },
  login: async (username: string, password: string) => { await csrf(); return request<{ user: User }>('/login', { method: 'POST', body: JSON.stringify({ username, password }) }); },
  me: () => request<{ user: User }>('/me'),
  logout: () => request<void>('/logout', { method: 'POST' }),
  dashboard: () => request<{ data: Dashboard }>('/dashboard'),
  products: (query = '', manage = false) => request<{ data: Product[]; categories: Category[] }>(`/products?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(manage ? { manage: '1' } : {}) })}`),
  createProduct: (values: ProductInput) => request<{ data: Product }>('/products', { method: 'POST', body: productForm(values) }),
  updateProduct: (id: number, values: ProductInput) => {
    const body = productForm(values);
    body.append('_method', 'PATCH');
    return request<{ data: Product }>(`/products/${id}`, { method: 'POST', body });
  },
  deactivateProduct: (id: number) => request<{ data: Product }>(`/products/${id}`, { method: 'DELETE' }),
  createCategory: (name: string) => request<{ data: Category }>('/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  createOrder: (order_type: Order['order_type'], table_number: string | null) => request<{ data: Order }>('/orders', { method: 'POST', body: JSON.stringify({ order_type, table_number }) }),
  updateOrder: (id: number, values: Partial<Pick<Order, 'order_type' | 'table_number' | 'note'>>) => request<{ data: Order }>(`/orders/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
  addItem: (id: number, product_id: number) => request<{ data: Order }>(`/orders/${id}/items`, { method: 'POST', body: JSON.stringify({ product_id }) }),
  quantity: (id: number, item: number, quantity: number) => request<{ data: Order }>(`/orders/${id}/items/${item}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
  removeItem: (id: number, item: number) => request<{ data: Order }>(`/orders/${id}/items/${item}`, { method: 'DELETE' }),
  pay: (id: number, method: string, received: number) => request<{ data: { order: Order; change: number } }>(`/orders/${id}/payments`, { method: 'POST', body: JSON.stringify({ method, received_amount: received }) }),
};

export const rupiah = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
