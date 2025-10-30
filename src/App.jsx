// src/App.jsx
import { useEffect, useMemo, useState, Suspense, lazy } from "react";
import { StoreProvider, useStore } from "./lib/store.jsx";

// Import your enhanced RoomsView
import RoomsView from "./features/rooms/RoomsView";

// Simple placeholder views for now
function DashboardView() {
  const { data } = useStore();
  
  return (
    <div style={{ padding: '20px' }}>
      <h1>Hotel Dashboard</h1>
      <p>Welcome to {data.settings?.propertyName || "My Hotel"} management system</p>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
        gap: '15px', 
        marginTop: '20px' 
      }}>
        <div style={{ 
          background: 'white', 
          padding: '20px', 
          borderRadius: '10px', 
          border: '1px solid #e5e7eb',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)' 
        }}>
          <h3 style={{ color: '#0b3b77', marginBottom: '10px' }}>Rooms</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#0b3b77' }}>
            {data.rooms?.length || 0}
          </p>
          <p style={{ color: '#6b7280', fontSize: '14px' }}>Total Rooms</p>
        </div>
        
        <div style={{ 
          background: 'white', 
          padding: '20px', 
          borderRadius: '10px', 
          border: '1px solid #e5e7eb',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)' 
        }}>
          <h3 style={{ color: '#10b981', marginBottom: '10px' }}>Guests</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#10b981' }}>
            {data.guests?.filter(g => !g.checkedOut)?.length || 0}
          </p>
          <p style={{ color: '#6b7280', fontSize: '14px' }}>In House</p>
        </div>
        
        <div style={{ 
          background: 'white', 
          padding: '20px', 
          borderRadius: '10px', 
          border: '1px solid #e5e7eb',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)' 
        }}>
          <h3 style={{ color: '#3b82f6', marginBottom: '10px' }}>Revenue</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#3b82f6' }}>
            Rs {data.payments?.reduce((sum, p) => sum + (p.amount || 0), 0)?.toLocaleString() || 0}
          </p>
          <p style={{ color: '#6b7280', fontSize: '14px' }}>Total Payments</p>
        </div>
      </div>
    </div>
  );
}

function GuestsView() {
  const { data, actions } = useStore();
  
  const addSampleGuest = () => {
    actions.addGuest({
      name: "John Doe",
      email: "john@example.com",
      phone: "+1234567890",
      roomNo: "",
      checkInDate: new Date().toISOString(),
      checkedIn: false,
      checkedOut: false
    });
  };

  const inHouseGuests = data.guests?.filter(g => !g.checkedOut) || [];
  const checkedOutGuests = data.guests?.filter(g => g.checkedOut) || [];

  return (
    <div style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1>Guests Management</h1>
        <button 
          onClick={addSampleGuest}
          style={{
            padding: '10px 20px',
            background: '#0b3b77',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: '600'
          }}
        >
          + Add Guest
        </button>
      </div>

      <div style={{ display: 'grid', gap: '20px' }}>
        <div style={{ 
          background: 'white', 
          padding: '20px', 
          borderRadius: '10px', 
          border: '1px solid #e5e7eb' 
        }}>
          <h3 style={{ color: '#0b3b77', marginBottom: '15px' }}>
            In House Guests ({inHouseGuests.length})
          </h3>
          {inHouseGuests.map(guest => (
            <div key={guest.id} style={{ 
              border: '1px solid #e5e7eb', 
              padding: '15px', 
              margin: '10px 0', 
              borderRadius: '8px',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{guest.name}</strong>
                  <p style={{ color: '#6b7280', margin: '5px 0' }}>{guest.email} • {guest.phone}</p>
                  {guest.roomNo && (
                    <span style={{ 
                      background: '#0b3b77', 
                      color: 'white', 
                      padding: '4px 8px', 
                      borderRadius: '12px', 
                      fontSize: '12px',
                      fontWeight: '600'
                    }}>
                      Room {guest.roomNo}
                    </span>
                  )}
                </div>
                <div>
                  {!guest.roomNo && (
                    <button 
                      style={{
                        padding: '8px 16px',
                        background: '#10b981',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        marginRight: '8px'
                      }}
                    >
                      Assign Room
                    </button>
                  )}
                  <button 
                    style={{
                      padding: '8px 16px',
                      background: '#ef4444',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '12px'
                    }}
                  >
                    Check Out
                  </button>
                </div>
              </div>
            </div>
          ))}
          {inHouseGuests.length === 0 && (
            <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>
              No guests currently in house
            </p>
          )}
        </div>

        <div style={{ 
          background: 'white', 
          padding: '20px', 
          borderRadius: '10px', 
          border: '1px solid #e5e7eb' 
        }}>
          <h3 style={{ color: '#6b7280', marginBottom: '15px' }}>
            Checked Out Guests ({checkedOutGuests.length})
          </h3>
          {checkedOutGuests.length === 0 && (
            <p style={{ color: '#6b7280', textAlign: 'center', padding: '20px' }}>
              No checked out guests
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// Lazy loaded components for future use
const CheckInView = lazy(() => Promise.resolve({ default: () => (
  <div style={{ padding: '20px' }}><h1>Check In</h1><p>Check in guests here</p></div>
) }));

const PaymentsView = lazy(() => Promise.resolve({ default: () => (
  <div style={{ padding: '20px' }}><h1>Payments</h1><p>Manage payments here</p></div>
) }));

const SettingsView = lazy(() => Promise.resolve({ default: () => (
  <div style={{ padding: '20px' }}><h1>Settings</h1><p>Configure hotel settings</p></div>
) }));

function LoginView() {
  const handleLogin = () => {
    const sessionData = {
      username: 'admin',
      name: 'Admin',
      role: 'owner',
      loginAt: new Date().toISOString()
    };
    localStorage.setItem("fd_session_v1", JSON.stringify(sessionData));
    window.location.reload();
  };

  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }}>
      <div style={{
        background: 'white',
        padding: '2rem',
        borderRadius: '10px',
        textAlign: 'center',
        boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
        minWidth: '300px'
      }}>
        <h1 style={{ color: '#0b3b77', marginBottom: '1rem' }}>Hotel Front Desk</h1>
        <p style={{ color: '#6b7280', marginBottom: '2rem' }}>Sign in to manage your hotel</p>
        <button 
          onClick={handleLogin}
          style={{
            padding: '12px 24px',
            background: '#0b3b77',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '16px',
            fontWeight: '600',
            width: '100%'
          }}
        >
          Quick Login as Admin
        </button>
      </div>
    </div>
  );
}

// Enhanced router with more tabs
function usePath() {
  const [path, setPath] = useState(() => {
    return window.location.hash.replace('#/', '') || 'dashboard';
  });

  useEffect(() => {
    const handleHashChange = () => {
      setPath(window.location.hash.replace('#/', '') || 'dashboard');
    };
    
    window.addEventListener('hashchange', handleHashChange);
    
    // Set initial hash if none
    if (!window.location.hash) {
      window.location.hash = '#/dashboard';
    }
    
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (to) => {
    window.location.hash = `#/${to}`;
  };

  return { path, navigate };
}

// Enhanced Shell with sync status
function Shell() {
  const { path, navigate } = usePath();
  const { refresh, syncStatus, lastSaved, unsavedChanges, forceSave } = useStore();
  
  const tabs = [
    { key: "dashboard", label: "Dashboard", to: "dashboard" },
    { key: "check-in", label: "Check In", to: "check-in" },
    { key: "guests", label: "Guests", to: "guests" },
    { key: "rooms", label: "Rooms", to: "rooms" },
    { key: "payments", label: "Payments", to: "payments" },
    { key: "settings", label: "Settings", to: "settings" },
  ];

  function formatTimeAgo(timestamp) {
    if (!timestamp) return '';
    const now = new Date();
    const time = new Date(timestamp);
    const diffMs = now - time;
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    return `${Math.floor(diffMins / 60)}h ago`;
  }

  return (
    <div>
      <nav style={{
        background: '#0b3b77',
        color: 'white',
        padding: '10px 20px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h1 style={{ fontSize: '18px', fontWeight: 'bold', margin: 0 }}>Hotel Front Desk</h1>
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
            {tabs.map(tab => (
              <button
                key={tab.key}
                onClick={() => navigate(tab.to)}
                style={{
                  background: path === tab.key ? 'rgba(255,255,255,0.2)' : 'transparent',
                  color: 'white',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '600',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => {
                  if (path !== tab.key) {
                    e.target.style.background = 'rgba(255,255,255,0.1)';
                  }
                }}
                onMouseOut={(e) => {
                  if (path !== tab.key) {
                    e.target.style.background = 'transparent';
                  }
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
          <div style={{
            padding: '4px 8px',
            background: syncStatus === 'syncing' ? '#f59e0b' : 
                       syncStatus === 'error' ? '#ef4444' : '#10b981',
            color: 'white',
            borderRadius: '12px',
            fontWeight: '600'
          }}>
            {syncStatus === 'syncing' && '🔄 Saving...'}
            {syncStatus === 'synced' && (unsavedChanges ? '⏳ Unsaved' : `✅ ${formatTimeAgo(lastSaved)}`)}
            {syncStatus === 'error' && '❌ Error'}
          </div>
          
          {unsavedChanges && (
            <button
              onClick={forceSave}
              style={{
                padding: '6px 12px',
                background: '#f59e0b',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              💾 Save
            </button>
          )}
          
          <button
            onClick={refresh}
            style={{
              padding: '6px 12px',
              background: 'rgba(255,255,255,0.1)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '600'
            }}
          >
            ↻ Refresh
          </button>
        </div>
      </nav>
      
      <main style={{ background: '#f8fafc', minHeight: 'calc(100vh - 60px)' }}>
        {path === 'dashboard' && <DashboardView />}
        {path === 'rooms' && <RoomsView />}
        {path === 'guests' && <GuestsView />}
        {path === 'check-in' && (
          <Suspense fallback={<div style={{ padding: '20px' }}>Loading Check In...</div>}>
            <CheckInView />
          </Suspense>
        )}
        {path === 'payments' && (
          <Suspense fallback={<div style={{ padding: '20px' }}>Loading Payments...</div>}>
            <PaymentsView />
          </Suspense>
        )}
        {path === 'settings' && (
          <Suspense fallback={<div style={{ padding: '20px' }}>Loading Settings...</div>}>
            <SettingsView />
          </Suspense>
        )}
      </main>
    </div>
  );
}

function AppInner() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const { data } = useStore();

  useEffect(() => {
    // Check for session
    try {
      const localSession = localStorage.getItem("fd_session_v1");
      if (localSession) {
        setSession(JSON.parse(localSession));
      }
    } catch (error) {
      console.error("Session check error:", error);
    }
    setReady(true);
  }, []);

  // Apply theme settings
  useEffect(() => {
    if (!data?.settings) return;

    const settings = data.settings;
    const theme = settings.theme || "light";

    const body = document.body;
    body.classList.toggle("theme-dark", theme === "dark");
    body.classList.toggle("theme-light", theme === "light");
  }, [data?.settings?.theme]);

  if (!ready) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        flexDirection: 'column',
        gap: '1rem',
        background: '#f8fafc'
      }}>
        <div style={{ 
          width: '40px', 
          height: '40px', 
          border: '4px solid #e5e7eb', 
          borderTop: '4px solid #0b3b77',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <div>Loading Hotel System...</div>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  return <Shell />;
}

export default function App() {
  return (
    <StoreProvider>
      <AppInner />
    </StoreProvider>
  );
}

// Add global styles
const styleSheet = document.createElement("style");
styleSheet.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: #f8fafc;
  }
  
  .theme-dark {
    background: #1f2937;
    color: #f9fafb;
  }
  
  .theme-light {
    background: #f8fafc;
    color: #1f2937;
  }
  
  * {
    box-sizing: border-box;
  }
`;
document.head.appendChild(styleSheet);