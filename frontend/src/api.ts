export type User = { id: number; name: string; role: string; outlet: { id: number; name: string } };
export type Category = { id: number; name: string };
export type Product = { id: number; category_id: number | null; category?: Category; name: string; price: number; stock: number; low_stock_threshold: number; image_url: string | null; is_available: boolean };
export type ProductInput = { name: string; category_id: number | null; price: number; stock: number; low_stock_threshold: number; image_url: string | null; is_available: boolean };
export type OrderItem = { id: number; product_id: number; name: string; quantity: number; unit_price: number; line_total: number };
export type Order = { id: number; number: string; status: 'open' | 'paid'; order_type: 'dine_in' | 'takeaway'; table_number: string | null; note: string | null; items: OrderItem[]; subtotal: number; tax: number; total: number };
export type Dashboard = { sales_today: number; paid_transactions: number; available_products: number; low_stock_products: number; recent_transactions: Array<{ number: string; order_type: string; created_at: string; total: number; status: string }>; low_stock: Array<Pick<Product, 'id' | 'name' | 'stock'>> };

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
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
  const response = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(cookie('XSRF-TOKEN') ? { 'X-XSRF-TOKEN': cookie('XSRF-TOKEN') } : {}), ...init.headers },
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.message || 'Permintaan tidak dapat diproses.');
  return body as T;
}

export const api = {
  login: async (username: string, password: string) => { await csrf(); return request<{ user: User }>('/login', { method: 'POST', body: JSON.stringify({ username, password }) }); },
  me: () => request<{ user: User }>('/me'),
  logout: () => request<void>('/logout', { method: 'POST' }),
  dashboard: () => request<{ data: Dashboard }>('/dashboard'),
  products: (query = '', manage = false) => request<{ data: Product[]; categories: Category[] }>(`/products?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(manage ? { manage: '1' } : {}) })}`),
  createProduct: (values: ProductInput) => request<{ data: Product }>('/products', { method: 'POST', body: JSON.stringify(values) }),
  updateProduct: (id: number, values: ProductInput) => request<{ data: Product }>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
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
