import { CheckoutCelebration } from './checkout-celebration';
import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { LocaleProvider } from './i18n';
import { Shop, Invitation, Tracking, Receipt, Access } from './shop';
const Admin = lazy(() => import('./admin').then((module) => ({ default: module.Admin })));
import './style.css';
import { BrandingProvider } from './branding';
import { ConnectionDialog } from './connectivity';
import { RenderError } from './render-error';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RenderError>
      <LocaleProvider>
        <BrandingProvider>
          <ConnectionDialog />
          <BrowserRouter>
            <CheckoutCelebration>
              <Suspense
                fallback={
                  <main className="access-page" role="status">
                    Laden …
                  </main>
                }
              >
                <Routes>
                  <Route path="/" element={<Shop />} />
                  <Route path="/invite" element={<Invitation />} />
                  <Route path="/track" element={<Tracking />} />
                  <Route path="/receipt" element={<Receipt />} />
                  <Route path="/login" element={<Access />} />
                  <Route path="/setup" element={<Access setup />} />
                  <Route path="/admin/*" element={<Admin />} />
                  <Route path="*" element={<Shop />} />
                </Routes>
              </Suspense>
            </CheckoutCelebration>
          </BrowserRouter>
        </BrandingProvider>
      </LocaleProvider>
    </RenderError>
  </React.StrictMode>,
);
