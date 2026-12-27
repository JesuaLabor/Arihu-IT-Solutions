import { useEffect } from 'react'
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router'
import { ChatWidget } from './components/ChatWidget'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import About from './pages/About'
import Book from './pages/Book'
import Contact from './pages/Contact'
import Faq from './pages/Faq'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import Privacy from './pages/Privacy'
import Project from './pages/Project'
import Projects from './pages/Projects'
import Services from './pages/Services'

function Layout() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    const target = document.getElementById(hash.slice(1))
    if (!target) {
      window.scrollTo(0, 0) // not returned: new browsers give a promise, and React would take it for a cleanup
      return
    }
    target.scrollIntoView()
    // Fonts that arrive later change the height of the text above, so land again, unless the visitor has moved on.
    const moved = new AbortController()
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(event, () => moved.abort(), { signal: moved.signal, passive: true })
    document.fonts?.ready.then(() => {
      if (!moved.signal.aborted) target.scrollIntoView()
      moved.abort()
    })
    return () => moved.abort()
  }, [pathname, hash, key])
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main">
        <Outlet />
      </main>
      <Footer />
      <ChatWidget />
    </>
  )
}

export const AppRoutes = () => (
  <Routes>
    <Route element={<Layout />}>
      <Route index element={<Home />} />
      <Route path="services" element={<Services />} />
      <Route path="projects" element={<Projects />} />
      <Route path="projects/:slug" element={<Project />} />
      <Route path="about" element={<About />} />
      <Route path="faq" element={<Faq />} />
      <Route path="contact" element={<Contact />} />
      <Route path="book" element={<Book />} />
      <Route path="privacy" element={<Privacy />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes>
)

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
