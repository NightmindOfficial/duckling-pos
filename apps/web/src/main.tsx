import { AppLoading } from './app-brand';
import { CheckoutCelebration } from './checkout-celebration';
import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { NotFound } from './not-found';
import { LocaleProvider } from './i18n';
import { Shop, Invitation, Tracking, Receipt, Access } from './shop';
const Admin = lazy(() => import('./admin').then((module) => ({ default: module.Admin })));
import './style.css';
import { BrandingProvider, BrandingReady } from './branding';
import { ConnectionDialog } from './connectivity';
import { RenderError } from './render-error';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RenderError>
      <LocaleProvider>
        <BrowserRouter>
          <BrandingProvider>
            <ConnectionDialog />
            <BrandingReady>
              <CheckoutCelebration>
                <Suspense
                  fallback={
                    <main className="access-page">
                      <AppLoading />
                    </main>
                  }
                >
                  <Routes>
                    <Route path="/" element={<Shop />} />
                    <Route path="/index.html" element={<Navigate to="/" replace />} />
                    <Route path="/invite" element={<Invitation />} />
                    <Route path="/track" element={<Tracking />} />
                    <Route path="/receipt" element={<Receipt />} />
                    <Route path="/login" element={<Access />} />
                    <Route path="/setup" element={<Access setup />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </CheckoutCelebration>
            </BrandingReady>
          </BrandingProvider>
        </BrowserRouter>
      </LocaleProvider>
    </RenderError>
  </React.StrictMode>,
);
