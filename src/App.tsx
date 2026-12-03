import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'
import TagsPage from './pages/tags/TagsPage'
import ColorsPage from './pages/colors/ColorsPage'
import CollectionsPage from './pages/collections/CollectionsPage'
import CategoriesPage from './pages/categories/CategoriesPage'
import ProductsPage from './pages/products/ProductsPage'
import ProductEditorPage from './pages/products/ProductEditorPage'
import BannersPage from './pages/banners/BannersPage'
import HomePicksPage from './pages/home-picks/HomePicksPage'
import JournalPostsPage from './pages/journal/JournalPostsPage'
import JournalCategoriesPage from './pages/journal/JournalCategoriesPage'
import JournalAuthorsPage from './pages/journal/JournalAuthorsPage'
import DiscountsPage from './pages/discounts/DiscountsPage'
import ReviewsPage from './pages/reviews/ReviewsPage'
import SupportPage from './pages/support/SupportPage'
import SupportTicketPage from './pages/support/SupportTicketPage'
import OrdersPage from './pages/orders/OrdersPage'
import OrderDetailPage from './pages/orders/OrderDetailPage'
import CustomersPage from './pages/customers/CustomersPage'
import NewSalePage from './pages/store/NewSalePage'
import StoreSalesPage from './pages/store/StoreSalesPage'
import StoreSaleDetailPage from './pages/store/StoreSaleDetailPage'
import StoreReportsPage from './pages/store/StoreReportsPage'
import StockPage from './pages/stock/StockPage'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './components/layout/AdminLayout'

/**
 * Developer component showcase (sample data only). Development builds only: in production
 * `import.meta.env.DEV` is false, so Vite drops this import and the page is not shipped.
 */
const Components = import.meta.env.DEV ? lazy(() => import('./pages/Components')) : null

/** The Journal editor brings the rich-text editor (Tiptap): loaded only when it's opened. */
const JournalEditorPage = lazy(() => import('./pages/journal/JournalEditorPage'))
const editorFallback = <div className="h-[600px] animate-pulse rounded-xl bg-white" />

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* Protected area — requires auth, rendered inside the admin layout */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          {Components && (
            <Route
              path="/components"
              element={
                <Suspense fallback={null}>
                  <Components />
                </Suspense>
              }
            />
          )}

          {/* Catalog */}
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/new" element={<ProductEditorPage key="new" />} />
          <Route path="/products/:id" element={<ProductEditorRoute />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/colors" element={<ColorsPage />} />

          {/* Marketing */}
          <Route path="/discounts" element={<DiscountsPage />} />
          <Route path="/banners" element={<BannersPage />} />
          <Route path="/home-picks" element={<HomePicksPage />} />

          {/* Journal (blog) */}
          <Route path="/journal" element={<JournalPostsPage />} />
          <Route
            path="/journal/new"
            element={
              <Suspense fallback={editorFallback}>
                <JournalEditorPage key="new" />
              </Suspense>
            }
          />
          <Route path="/journal/categories" element={<JournalCategoriesPage />} />
          <Route path="/journal/authors" element={<JournalAuthorsPage />} />
          <Route path="/journal/:id" element={<JournalEditorRoute />} />

          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/support/:id" element={<SupportTicketRoute />} />

          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrderDetailRoute />} />
          <Route path="/customers" element={<CustomersPage />} />

          <Route path="/store/new" element={<NewSalePage />} />
          <Route path="/store/sales" element={<StoreSalesPage />} />
          <Route path="/store/sales/:id" element={<StoreSaleDetailRoute />} />
          <Route path="/store/reports" element={<StoreReportsPage />} />
          <Route path="/stock" element={<StockPage />} />

          <Route path="*" element={<Placeholder />} />
        </Route>
      </Route>
    </Routes>
  )
}

/** A fresh editor per product id (no state carried over from /products/new). */
function ProductEditorRoute() {
  const { id } = useParams()
  return <ProductEditorPage key={id} id={id} />
}

/** A fresh Journal editor per post id. */
function JournalEditorRoute() {
  const { id } = useParams()
  return (
    <Suspense fallback={editorFallback}>
      <JournalEditorPage key={id} id={id} />
    </Suspense>
  )
}

/** A fresh order view per id (no open dialog carried over). */
function OrderDetailRoute() {
  const { id } = useParams()
  return <OrderDetailPage key={id} />
}

/** A fresh ticket view per id (no reply draft carried over). */
function SupportTicketRoute() {
  const { id } = useParams()
  return <SupportTicketPage key={id} />
}

export default App

/** Remount per sale so one sale's state never shows on the next. */
function StoreSaleDetailRoute() {
  const { id } = useParams()
  return <StoreSaleDetailPage key={id} />
}
