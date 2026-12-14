import { Route, Routes } from 'react-router-dom';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './Account';
import { BuildPage } from './BuildPage';
import { Builder } from './Builder';
import { Gallery } from './Gallery';
import { Conduct, Privacy, Terms } from './Legal';
import { PriceHistoryPage } from './PriceHistoryPage';
import { ProductCategory, Products } from './Products';
import { SettingsPage } from './Settings';
import { Summary } from './Summary';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Builder />} />
      <Route path="/b/:slug" element={<Builder />} />
      <Route path="/builds" element={<Gallery />} />
      <Route path="/builds/:slug" element={<BuildPage />} />
      <Route path="/price-history" element={<PriceHistoryPage />} />
      <Route path="/summary" element={<Summary />} />
      <Route path="/products" element={<Products />} />
      <Route path="/products/:cat" element={<ProductCategory />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/account" element={<SettingsPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/conduct" element={<Conduct />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Builder />} />
    </Routes>
  );
}
