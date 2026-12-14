import { Route, Routes } from 'react-router-dom';
import { BuildPage } from './BuildPage';
import { Builder } from './Builder';
import { Gallery } from './Gallery';
import { Conduct, Privacy, Terms } from './Legal';
import { ProductCategory, Products } from './Products';
import { Summary } from './Summary';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Builder />} />
      <Route path="/b/:slug" element={<Builder />} />
      <Route path="/builds" element={<Gallery />} />
      <Route path="/builds/:slug" element={<BuildPage />} />
      <Route path="/summary" element={<Summary />} />
      <Route path="/products" element={<Products />} />
      <Route path="/products/:cat" element={<ProductCategory />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/conduct" element={<Conduct />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Builder />} />
    </Routes>
  );
}
