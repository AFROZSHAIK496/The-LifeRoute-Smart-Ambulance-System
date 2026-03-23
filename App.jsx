import { Routes, Route } from 'react-router'
import EmergencyType from './pages/EmergencyType'
import EmergencyDetails from './pages/EmergencyDetails'
import Hospitals from './pages/Hospitals'
import Confirmation from './pages/Confirmation'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<EmergencyType />} />
      <Route path="/details" element={<EmergencyDetails />} />
      <Route path="/hospitals" element={<Hospitals />} />
      <Route path="/confirmation" element={<Confirmation />} />
    </Routes>
  )
}