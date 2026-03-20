import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Citizens from './pages/Citizens'
import Proposals from './pages/Proposals'
import Laws from './pages/Laws'
import Propose from './pages/Propose'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/citizens" element={<Citizens />} />
        <Route path="/proposals" element={<Proposals />} />
        <Route path="/laws" element={<Laws />} />
        <Route path="/propose" element={<Propose />} />
      </Routes>
    </Layout>
  )
}
