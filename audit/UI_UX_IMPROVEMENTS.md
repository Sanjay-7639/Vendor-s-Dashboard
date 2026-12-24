# UI / UX & Animation Improvements

**Primary Color System Preserved:** Green (`#16A34A` primary, `#15803D` dark, `#22C55E` success, `#F59E0B` warning, `#EF4444` danger, `#3B82F6` info).  
**Accessibility:** Global `<MotionConfig reducedMotion="user">` wraps the persistent layout shell in [DashboardLayout.jsx](file:///d:/college%20projects/personal%20project/client/src/components/Layout/DashboardLayout.jsx).

---

## 1. Visual & Layout Refinements

- **Persistent Shell:** Fixed desktop collapsible sidebar (`260px` expanded / `76px` collapsed), sticky compact header with breadcrumb + IST clock + user profile dropdown, and responsive mobile drawer with overlay.
- **Smooth Page Transitions:** `180ms` fade + `8px` vertical glide (`AnimatePresence mode="wait"`) strictly on the `<Outlet />` content region — sidebar and header stay mounted without full-page flicker.
- **Active Navigation Indicator:** Smooth Framer Motion `layoutId="activeNavIndicator"` highlight across active sidebar routes.
- **Admin Dashboard Upgrade:** Organized into two clean KPI strips (`Today's Collection`, `Morning / Evening Today`, `Active Vendors`, `Net Payable Balance`, `Current Settlement Cycle`, `All-Time Milk Volume`, `Avg Milk Quality`, `Last MCU Sync`), a real 14-day Morning vs Evening collection chart, route breakdown bars, and a 8-row recent collections table.
- **MCU Sync Center Upgrade:** Added independent **Morning Shift Sync** and **Evening Shift Sync** cards with `#16A34A` green progress bars and real unit formatting (`Bytes`, `KB`, `MB`, `GB`), honestly showing `Disconnected / Idle` when no hardware stream is active.
- **Vendor Mobile Focus:** Focused `VendorDashboard.jsx` on today's collection split + net balance preview, added date-range/shift filtering + pagination + CSV export in `MyDeliveries.jsx`, and added `VendorPayments.jsx` showing Gross Milk Earnings, Cattle Feed Deductions, Estimated Net Balance, and masked settlement bank details.
- **Responsive Breakpoints (`index.css`):** Added responsive `.stat-grid`, `.two-col-grid`, `.chart-grid`, `.login-grid`, `.login-branding-col`, `.hide-sm`, `.desktop-only-btn`, `.live-clock-wrap`, and `.data-table-wrap` rules for `<=768px` and `<=480px` viewports.
