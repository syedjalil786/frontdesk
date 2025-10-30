// src/lib/store.jsx
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

const DEFAULT_STATE = {
  rooms: [
    {
      id: "room1",
      number: "101",
      type: "Deluxe",
      floor: "1",
      rent: 5000,
      status: "Ready",
      note: "Sea view",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: "room2", 
      number: "102",
      type: "Standard",
      floor: "1",
      rent: 3000,
      status: "Ready",
      note: "Garden view",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ],
  guests: [
    {
      id: "guest1",
      name: "John Doe",
      email: "john@example.com",
      phone: "+1234567890",
      roomNo: "101",
      checkInDate: new Date().toISOString(),
      checkedIn: true,
      checkedOut: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ],
  payments: [],
  orders: [],
  expenses: [],
  arrivals: [],
  users: [],
  activity: [],
  settings: {
    propertyName: "My Hotel",
    address: "",
    phone: "",
    currency: "Rs",
    hideSettingsForStaff: true,
    allowStaffActivityView: false,
    theme: "light",
    density: "comfortable"
  },
  _rev: 0,
  _updatedAt: null,
};

// Enhanced mock supabase with auto-save simulation
export const supabase = {
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ 
          data: { 
            id: 'main', 
            data: DEFAULT_STATE,
            updatedAt: new Date().toISOString()
          }, 
          error: null 
        })
      })
    }),
    upsert: async (data) => { 
      console.log('📦 Auto-saving to server:', data);
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, 500));
      return { error: null };
    }
  }),
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    signOut: async () => ({ error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
  }
};

const StoreCtx = createContext(null);
export const useStore = () => {
  const ctx = useContext(StoreCtx);
  if (!ctx) {
    throw new Error("useStore must be used within a StoreProvider");
  }
  return ctx;
};

// Auto-save manager
class AutoSaveManager {
  constructor() {
    this.timeoutId = null;
    this.pendingSave = null;
    this.isSaving = false;
  }

  scheduleSave(data, callback) {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }

    this.pendingSave = { data, callback };

    this.timeoutId = setTimeout(() => {
      this.executeSave();
    }, 1000);
  }

  async executeSave() {
    if (this.isSaving || !this.pendingSave) return;

    this.isSaving = true;
    const { data, callback } = this.pendingSave;
    this.pendingSave = null;

    try {
      console.log('🔄 Auto-saving to server...');
      await supabase.from("app_state").upsert({ 
        id: 'main', 
        data: data 
      });
      
      console.log('✅ Auto-save successful');
      if (callback) callback('synced');
    } catch (error) {
      console.error('💥 Auto-save error:', error);
      if (callback) callback('error');
    } finally {
      this.isSaving = false;
    }
  }

  cancelPendingSave() {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.pendingSave = null;
  }
}

export function StoreProvider({ children }) {
  const [data, setData] = useState(DEFAULT_STATE);
  const [loading, setLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState('synced');
  const [lastSaved, setLastSaved] = useState(new Date().toISOString());
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  
  const autoSaveManager = useRef(new AutoSaveManager());

  // Load data on mount
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data: row } = await supabase
        .from("app_state")
        .select("data, updatedAt")
        .eq("id", 'main')
        .maybeSingle();
      
      if (row?.data) {
        setData(row.data);
        setLastSaved(row.updatedAt);
      }
      setSyncStatus('synced');
    } catch (error) {
      console.error("Load error:", error);
      setSyncStatus('error');
    } finally {
      setLoading(false);
    }
  };

  const update = async (fnOrNext) => {
    return new Promise((resolve) => {
      setData((prevData) => {
        const before = JSON.parse(JSON.stringify(prevData));

        let after;
        if (typeof fnOrNext === "function") {
          const work = JSON.parse(JSON.stringify(before));
          const result = fnOrNext(work);
          after = result === undefined ? work : result;
        } else {
          after = { ...before, ...fnOrNext };
        }

        // Update revision and timestamp
        after._rev = (before._rev || 0) + 1;
        after._updatedAt = new Date().toISOString();

        // Update local state immediately (optimistic update)
        setUnsavedChanges(true);

        // Schedule auto-save
        autoSaveManager.current.scheduleSave(after, (status) => {
          setSyncStatus(status);
          if (status === 'synced') {
            setLastSaved(new Date().toISOString());
            setUnsavedChanges(false);
          }
        });

        resolve(after);
        return after;
      });
    });
  };

  const refresh = async () => {
    await loadData();
  };

  const money = (amount) => `${data.settings?.currency || "Rs"} ${Number(amount || 0).toLocaleString()}`;

  const actions = useMemo(() => ({
    addRoom: (roomData) => update(draft => {
      const newRoom = {
        id: Math.random().toString(36).slice(2, 10),
        ...roomData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      draft.rooms.push(newRoom);
    }),
    updateRoom: (roomId, updates) => update(draft => {
      const roomIndex = draft.rooms.findIndex(r => r.id === roomId);
      if (roomIndex !== -1) {
        draft.rooms[roomIndex] = { 
          ...draft.rooms[roomIndex], 
          ...updates, 
          updatedAt: new Date().toISOString() 
        };
      }
    }),
    deleteRoom: (roomId) => update(draft => {
      draft.rooms = draft.rooms.filter(r => r.id !== roomId);
    }),
    addGuest: (guestData) => update(draft => {
      const newGuest = {
        id: Math.random().toString(36).slice(2, 10),
        ...guestData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      draft.guests.push(newGuest);
    }),
    updateGuest: (guestId, updates) => update(draft => {
      const guestIndex = draft.guests.findIndex(g => g.id === guestId);
      if (guestIndex !== -1) {
        draft.guests[guestIndex] = { 
          ...draft.guests[guestIndex], 
          ...updates, 
          updatedAt: new Date().toISOString() 
        };
      }
    }),
    forceSave: async () => {
      autoSaveManager.current.cancelPendingSave();
      setSyncStatus('syncing');
      try {
        await supabase.from("app_state").upsert({ 
          id: 'main', 
          data: data 
        });
        setSyncStatus('synced');
        setLastSaved(new Date().toISOString());
        setUnsavedChanges(false);
        return true;
      } catch (error) {
        setSyncStatus('error');
        return false;
      }
    }
  }), [update, data]);

  const ctx = useMemo(() => ({
    data,
    loading,
    update,
    refresh,
    money,
    isOwner: () => true,
    canSeeSettings: () => true,
    canSeeActivity: () => true,
    syncStatus,
    lastSaved,
    unsavedChanges,
    actions,
    forceSave: actions.forceSave
  }), [data, loading, syncStatus, lastSaved, unsavedChanges, actions]);

  return <StoreCtx.Provider value={ctx}>{children}</StoreCtx.Provider>;
}