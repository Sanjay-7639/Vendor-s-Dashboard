import {
  LayoutDashboard, Users, UserCheck, Navigation, Radio, BarChart3,
  ClipboardList, Settings, Milk, Package, Building2, Wallet, UserCog, PlusCircle
} from 'lucide-react';

/**
 * Centralized Role-Based Navigation Configuration
 * Matches consolidated Admin, Supervisor, and Vendor workflows with zero duplicate links.
 */
export const navItemsByRole = {
  ADMIN: [
    {
      category: 'Overview',
      items: [
        { label: 'Dashboard', path: '/admin', icon: LayoutDashboard },
      ],
    },
    {
      category: 'Dairy Operations',
      items: [
        { label: 'Milk Collection', path: '/admin/collection-entry', icon: PlusCircle },
        { label: 'MCU Synchronization', path: '/admin/sync', icon: Radio },
        { label: 'Collection History', path: '/supervisor/collection', icon: Milk },
      ],
    },
    {
      category: 'Management',
      items: [
        { label: 'Vendors', path: '/admin/vendors', icon: Users, matchPaths: ['/admin/vendors', '/admin/vendors/bulk-import', '/admin/bank-bulk-update'] },
        { label: 'Supervisors', path: '/admin/supervisors', icon: UserCheck },
        { label: 'Routes', path: '/admin/routes', icon: Navigation },
      ],
    },
    {
      category: 'Finance',
      items: [
        { label: 'Payments & Settlements', path: '/admin/payments', icon: Wallet },
        { label: 'Cattle Feed & Deductions', path: '/admin/cattle-feed', icon: Package },
      ],
    },
    {
      category: 'Reports',
      items: [
        { label: 'Reports Center', path: '/admin/reports', icon: BarChart3 },
      ],
    },
    {
      category: 'Administration',
      items: [
        { label: 'System Settings', path: '/admin/settings', icon: Settings },
        { label: 'Audit Logs', path: '/admin/audit', icon: ClipboardList },
        { label: 'Profile', path: '/profile', icon: UserCog },
      ],
    },
  ],
  SUPERVISOR: [
    {
      category: 'Overview',
      items: [
        { label: 'Dashboard', path: '/supervisor', icon: LayoutDashboard },
      ],
    },
    {
      category: 'Operations',
      items: [
        { label: 'Milk Collection', path: '/supervisor/entry', icon: Milk },
        { label: 'MCU Synchronization', path: '/admin/sync', icon: Radio },
        { label: 'Collection History', path: '/supervisor/collection', icon: ClipboardList },
      ],
    },
    {
      category: 'Management',
      items: [
        { label: 'Authorized Vendors', path: '/admin/vendors', icon: Users },
        { label: 'Assigned Routes', path: '/supervisor/routes', icon: Navigation },
      ],
    },
    {
      category: 'Reports & Account',
      items: [
        { label: 'Reports Center', path: '/admin/reports', icon: BarChart3 },
        { label: 'Profile', path: '/profile', icon: UserCog },
      ],
    },
  ],
  VENDOR: [
    {
      category: 'My Account',
      items: [
        { label: 'Dashboard', path: '/vendor', icon: LayoutDashboard },
        { label: 'My Collections', path: '/vendor/deliveries', icon: Milk, matchPaths: ['/vendor/deliveries', '/vendor/collections'] },
        { label: 'My Payments', path: '/vendor/payments', icon: Wallet },
        { label: 'Bank Details', path: '/vendor/bank', icon: Building2 },
        { label: 'My Profile', path: '/profile', icon: UserCog },
      ],
    },
  ],
};

export const ROUTE_META = {
  '/admin':                     { title: 'Admin Overview',          breadcrumb: 'Overview' },
  '/admin/collection-entry':    { title: 'Milk Collection Entry',   breadcrumb: 'Dairy Operations / Milk Collection' },
  '/admin/sync':                { title: 'MCU Synchronization Center', breadcrumb: 'Dairy Operations / MCU Sync' },
  '/mcu-import':                { title: 'MCU Synchronization Center', breadcrumb: 'Dairy Operations / File Import' },
  '/supervisor/collection':     { title: 'Collection History',      breadcrumb: 'Operations / Collection History' },
  '/admin/vendors':             { title: 'Vendor Management',       breadcrumb: 'Management / Vendors' },
  '/admin/vendors/bulk-import': { title: 'Bulk Vendor Import',      breadcrumb: 'Management / Vendors / Bulk Import' },
  '/admin/bank-bulk-update':    { title: 'Bulk Account & Name Update', breadcrumb: 'Management / Vendors / Bulk Accounts' },
  '/admin/supervisors':         { title: 'Supervisor Management',   breadcrumb: 'Management / Supervisors' },
  '/admin/routes':              { title: 'Routes Management',       breadcrumb: 'Management / Routes' },
  '/admin/payments':            { title: 'Payments & Settlements',  breadcrumb: 'Finance / Settlements' },
  '/admin/cattle-feed':         { title: 'Cattle Feed & Deductions',breadcrumb: 'Finance / Cattle Feed' },
  '/admin/reports':             { title: 'Reports Center',          breadcrumb: 'Reports / Reports Center' },
  '/admin/settings':            { title: 'System Settings',         breadcrumb: 'Administration / Settings' },
  '/admin/audit':               { title: 'Audit Logs',              breadcrumb: 'Administration / Audit Logs' },
  '/supervisor':                { title: 'Supervisor Overview',     breadcrumb: 'Overview' },
  '/supervisor/entry':          { title: 'Milk Collection Entry',   breadcrumb: 'Operations / Collection Entry' },
  '/supervisor/routes':         { title: 'Assigned Routes',         breadcrumb: 'Management / Assigned Routes' },
  '/vendor':                    { title: 'My Dashboard',            breadcrumb: 'Overview' },
  '/vendor/deliveries':         { title: 'My Collections',          breadcrumb: 'My Account / My Collections' },
  '/vendor/collections':        { title: 'My Collections',          breadcrumb: 'My Account / My Collections' },
  '/vendor/payments':           { title: 'My Payments & Settlement',breadcrumb: 'My Account / My Payments' },
  '/vendor/bank':               { title: 'Bank Account Details',    breadcrumb: 'My Account / Bank Details' },
  '/profile':                   { title: 'My Profile & Security',   breadcrumb: 'User / Profile' },
};
