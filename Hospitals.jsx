import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import MapComponent from '../components/MapComponent'
import HospitalCard from '../components/HospitalCard'
import { calculateRoutes , getNearbyHospitals, filterBySpecialty } from '../utils/routing'

import { sendTelegramNotification } from '../utils/notifications'


export default function Hospitals() {
   const { state } = useLocation();
  const navigate = useNavigate();
  const [hospitals, setHospitals] = useState([]);
  const [routes, setRoutes] = useState([]); // Initialize routes state
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [patientDetails, setPatientDetails] = useState({
    name: '',
    age: '',
    condition: ''
  });
  const [emergencyType, setEmergencyType] = useState(''); // Default or from user selection
  const [notificationState, setNotificationState] = useState({
    status: '', // 'success', 'error', or ''
    message: ''
  });

  const currentLocation = state?.position || [0, 0];

  // Set emergency type and patient details from state
  useEffect(() => {
    if (state?.emergencyType) {
      setEmergencyType(state.emergencyType);
    }
    if (state?.patientDetails) {
      setPatientDetails(state.patientDetails);
    }
  }, [state]);

  // Update the useEffect in Hospitals.jsx
  const fetchHospitalsAndRoutes = async () => {
    setLoading(true);
    setError(null);

    try {
      // 1. Get current location properly
      let location = currentLocation;
      
      // If no location from state, try geolocation API
      if (location[0] === 0 && location[1] === 0) {
        location = await getCurrentPosition();
      }

      // 2. Get hospitals with fallback
      const hospitals = await getNearbyHospitals(location) || [];
      
      // 3. Filter hospitals by emergency type
      const filteredHospitals = filterBySpecialty(hospitals, emergencyType);
      
      // 4. Calculate routes with error handling
      const routes = await calculateRoutes(location, filteredHospitals);
      setRoutes(routes);

      // 4. Merge data safely
      const hospitalsWithRoutes = filteredHospitals.map((h, i) => ({
        ...h,
        route: routes[i] || { distance: 0, duration: 0 }
      }));

      // 5. Sort hospitals by distance (nearest first)
      const sortedHospitals = [...hospitalsWithRoutes].sort((a, b) => 
        a.route.distance - b.route.distance
      );

      setHospitals(sortedHospitals);

      // 6. Auto-select nearest option if available
      if (sortedHospitals.length > 0) {
        setSelectedHospital(sortedHospitals[0]);
      }

    } catch (err) {
      setError(err.message);
      console.error('Hospital fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Get user's current position
  const getCurrentPosition = () => {
    return new Promise((resolve, reject) => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve([pos.coords.latitude, pos.coords.longitude]),
          (err) => {
            console.warn('Geolocation error:', err);
            resolve([0, 0]); // Still resolve with fallback
          }
        );
      } else {
        resolve([0, 0]); // Fallback if geolocation not supported
      }
    });
  };

  useEffect(() => {
    if (emergencyType) {
      fetchHospitalsAndRoutes();
    }
  }, [emergencyType]);

  const handleHospitalSelect = async (hospital) => {
    setSelectedHospital(hospital);
    
    try {
      // Send Telegram notification using your existing function
      const notificationResponse = await sendTelegramNotification({
        hospital: {
          ...hospital,
          position: hospital.position || [0, 0] // Ensure position exists
        },
        patient: setPatientDetails(patientDetails),
        emergencyType: emergencyType,
        eta: Math.round(hospital.routes.duration / 60)
      });

      // Optional: Save notification receipt to state
      setNotificationState({
        status: 'success',
        message: `${hospital.name} notified successfully`,
        telegramMessageId: notificationResponse?.result?.message_id
      });

      // Optional: Open Telegram group chat
      if (notificationResponse?.result?.chat?.id) {
        const chatId = notificationResponse.result.chat.id.toString().replace('-100', '');
        window.open(
          `https://t.me/c/${chatId}/${notificationResponse.result.message_id}`,
          '_blank'
        );
      }

    } catch (error) {
      setNotificationState({
        status: 'error',
        message: `Failed to notify ${hospital.name}: ${error.message}`
      });
      
      // Fallback to browser notifications if Telegram fails
      if (Notification.permission === 'granted') {
        new Notification('Emergency Alert', {
          body: `Could not send Telegram alert. Please manually contact ${hospital.name}`
        });
      }
    }
  };

  if (loading) return <LoadingSpinner />
  if (error) return <ErrorDisplay message={error} />

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <h1 className="text-3xl font-bold text-center mb-8">Select Hospital</h1>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Hospital List */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Nearby Hospitals</h2>
          <div className="space-y-3">
            {hospitals.map((hospital, index) => (
              <HospitalCard 
                key={hospital.id}
                hospital={hospital}
                route={routes[index]}
                isSelected={selectedHospital?.id === hospital.id}
                onSelect={() => handleHospitalSelect(hospital)}
              />
            ))}
          </div>
        </div>

        {/* Map View */}
        <div className="lg:col-span-2">
          <div className="bg-white p-4 rounded-lg shadow-md">
            <MapComponent 
              center={state.position} 
              hospitals={hospitals}
              routes={routes}
              selectedHospital={selectedHospital}
            />
          </div>
          
          {selectedHospital && (
            <div className="mt-4 bg-white p-4 rounded-lg shadow-md">
              <h3 className="font-semibold text-lg mb-2">Selected: {selectedHospital.name}</h3>
              <p>Estimated travel time: {selectedHospital.route.duration > 0 ? Math.max(1, Math.round(selectedHospital.route.duration / 60)) : 'Calculating...'} minutes</p>
              <p>Distance: {selectedHospital.route.distance > 0 ? (selectedHospital.route.distance / 1000).toFixed(1) : 'Calculating...'} km</p>
              <button
                onClick={() => navigate('/confirmation', { state: { ...state, selectedHospital } })}
                className="mt-4 w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-md"
              >
                Confirm Selection
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Helper components
function LoadingSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
    </div>
  )
}

function ErrorDisplay({ message }) {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
        <strong>Error:</strong> {message}
      </div>
    </div>
  )
}