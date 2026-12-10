import { Route, Routes } from 'react-router-dom';
import { Builder } from './Builder';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Builder />} />
      <Route path="/b/:slug" element={<Builder />} />
      <Route path="*" element={<Builder />} />
    </Routes>
  );
}
