'use client';
import React from 'react';
import {
  LayoutDashboard,
  Mic,
  BookOpenText,
  Inbox,
  Bell,
  Settings,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { BrandFullLogo } from './BrandLogo.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function NavigationBar({
  activeTab = 'home',
  onTabChange,
  role = 'WORKER',
  user = {},
  pendingVerificationCount = 0,
  unreadNotifications = 0,
  isCollapsed = false,
  onToggleCollapse,
}) {
  const { t } = useTranslation();

  const workerMobileTabs = [
    { id: 'home', label: t('navigation.home'), icon: LayoutDashboard },
    { id: 'bolo', label: t('navigation.bolo'), icon: Mic },
    { id: 'hisaab', label: t('navigation.hisaab'), icon: BookOpenText },
    { id: 'settings', label: t('navigation.settings'), icon: Settings },
  ];

  const workerSidebarTabs = [
    { id: 'home', label: t('navigation.home'), icon: LayoutDashboard },
    { id: 'bolo', label: t('navigation.bolo'), icon: Mic },
    { id: 'hisaab', label: t('navigation.hisaab'), icon: BookOpenText },
    {
      id: 'notifications',
      label: t('navigation.notifications'),
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
    { id: 'settings', label: t('navigation.settings'), icon: Settings },
  ];

  const contractorTabs = [
    { id: 'home', label: t('navigation.home'), icon: LayoutDashboard },
    {
      id: 'contractor',
      label: t('navigation.contractor'),
      icon: Inbox,
      badge: pendingVerificationCount > 0 ? pendingVerificationCount : null,
    },
    {
      id: 'notifications',
      label: t('navigation.notifications'),
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
    { id: 'settings', label: t('navigation.settings'), icon: Settings },
  ];

  const sidebarTabs = role === 'CONTRACTOR' ? contractorTabs : workerSidebarTabs;
  const mobileTabs = role === 'CONTRACTOR' ? contractorTabs : workerMobileTabs;

  return (
    <>
      {/* Tablet (Collapsible) & Desktop Left Sidebar */}
      <aside
        aria-label={t('navigation.primaryAria')}
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 md:top-16 bg-white border-e border-stone-200 py-3 z-30 transition-all duration-200 ${
          isCollapsed ? 'md:w-[72px] px-2' : 'md:w-64 px-3'
        }`}
      >
        {/* Collapse Toggle + Brand */}
        <div
          className={`flex items-center pb-3 mb-2 border-b border-stone-100 ${
            isCollapsed ? 'justify-center' : 'justify-between px-1'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <BrandFullLogo width={42} height={42} />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#063B25] truncate">{t('brand.name')}</p>
                <p className="text-[10px] text-[#52525B] truncate">
                  {role === 'CONTRACTOR' ? t('dashboard.contractorRoleBadge') : t('dashboard.workerRoleBadge')}
                </p>
              </div>
            </div>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
              title={isCollapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
              className="w-9 h-9 rounded-lg border border-stone-200 text-[#52525B] hover:text-[#075B35] hover:bg-[#f1f8f4] flex items-center justify-center transition-colors shrink-0"
            >
              {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          )}
        </div>

        <nav className="space-y-1 flex-1 overflow-y-auto">
          {sidebarTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                title={tab.label}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center rounded-xl text-sm font-semibold transition-colors relative ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-[#075B35] text-white shadow-sm'
                    : 'text-[#18181B] hover:bg-[#f1f8f4] hover:text-[#075B35]'
                }`}
              >
                <span className={`flex items-center gap-3 min-w-0 ${isCollapsed ? 'justify-center' : ''}`}>
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  {!isCollapsed && <span className="truncate">{tab.label}</span>}
                </span>

                {tab.badge && !isCollapsed && (
                  <span className="bg-[#F28C28] text-white text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums shrink-0">
                    {tab.badge}
                  </span>
                )}
                {tab.badge && isCollapsed && (
                  <span className="absolute top-1 end-1 bg-[#F28C28] text-white text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Compact Profile Strip in Sidebar Footer */}
        {!isCollapsed && user?.name && (
          <div className="pt-3 mt-2 border-t border-stone-100 px-2">
            <p className="text-xs font-bold text-[#18181B] truncate">{user.name}</p>
            <p className="text-[11px] text-[#52525B] truncate">{user.phone}</p>
          </div>
        )}
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={t('navigation.mobileAria')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-stone-200 shadow-lg pb-safe"
      >
        <div className="max-w-xl mx-auto px-1 py-1 flex items-center justify-around">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex-1 min-w-0 min-h-[50px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors relative ${
                  isActive ? 'text-[#075B35] font-bold' : 'text-[#52525B] hover:text-[#18181B] font-medium'
                }`}
              >
                <div
                  className={`w-10 h-7 rounded-lg flex items-center justify-center mb-0.5 transition-colors ${
                    isActive ? 'bg-[#f1f8f4] text-[#075B35]' : 'bg-transparent'
                  }`}
                >
                  <Icon className={`w-[18px] h-[18px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} aria-hidden="true" />
                </div>
                <span className="text-[10px] min-[375px]:text-[11px] leading-[1.15] text-center line-clamp-2 max-w-full px-0.5">
                  {tab.label}
                </span>
                {tab.badge && (
                  <span className="absolute top-0.5 end-[18%] bg-[#F28C28] text-white font-bold text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
