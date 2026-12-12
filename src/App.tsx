import React, { useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AnalyticsPage } from './components/AnalyticsPage.tsx';
import { AuthPage } from './components/AuthPage.tsx';
import { CitizenDashboard } from './components/CitizenDashboard.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { OrganizationDashboard } from './components/OrganizationDashboard.tsx';
import { PublicExplorer } from './components/PublicExplorer.tsx';
import { ReportDetailPage } from './components/ReportDetailPage.tsx';
import { ReportSubmissionPage } from './components/ReportSubmissionPage.tsx';
import { TopNav, type AppRoute } from './components/TopNav.tsx';
import { AppProvider } from './context/AppContext.tsx';

function AppShell() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [routeParam, setRouteParam] = useState<string>('');

  const handleNavigate = (nextRoute: AppRoute, param = '') => {
    setRoute(nextRoute);
    setRouteParam(param);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#111827] dark:bg-[#0B0F0E] dark:text-[#F3F4F6]">
      <TopNav activeRoute={route} onNavigate={handleNavigate} />

      <main>
        {route === 'landing' && <LandingPage onNavigate={handleNavigate} />}
        {route === 'explorer' && (
          <PublicExplorer initialMode="list" onNavigate={handleNavigate} />
        )}
        {route === 'map' && (
          <PublicExplorer initialMode="map" onNavigate={handleNavigate} />
        )}
        {route === 'analytics' && <AnalyticsPage />}
        {route === 'submit' && <ReportSubmissionPage onNavigate={handleNavigate} />}
        {route === 'detail' && routeParam && (
          <ReportDetailPage identifier={routeParam} onNavigate={handleNavigate} />
        )}
        {route === 'auth' && <AuthPage onNavigate={handleNavigate} />}
        {route === 'citizen' && <CitizenDashboard onNavigate={handleNavigate} />}
        {route === 'admin' && <AdminDashboard onNavigate={handleNavigate} />}
        {route === 'organization' && (
          <OrganizationDashboard onNavigate={handleNavigate} />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
