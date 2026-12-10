import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { useSession } from './auth/useSession';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { NewOrderPage } from './pages/NewOrderPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductPage } from './pages/ProductPage';
import { RegisterPage } from './pages/RegisterPage';
import { StockPage } from './pages/StockPage';

export function AppRoutes() {
  const session = useSession();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={session ? <Layout /> : <Navigate to="/login" replace />}>
        <Route path="/stock" element={<StockPage />} />
        <Route path="/stock/:id" element={<ProductPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/new" element={<NewOrderPage />} />
        <Route path="/orders/:number" element={<OrderPage />} />
      </Route>
      <Route path="*" element={<Navigate to={session ? '/orders' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
