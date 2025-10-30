import React, { useState } from 'react';

const TopNav = ({ onNavigate }) => {
  const [activeMenu, setActiveMenu] = useState('Dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const menuData = [
    {
      name: 'Dashboard',
      icon: 'fas fa-tachometer-alt',
      items: [
        'Businesses',
        'Resources', 
        'Check in',
        'In House',
        'Search',
        'Arrivals',
        'Department',
        'Forecast',
        'Availability Chart',
        'Download Portfolio'
      ]
    },
    {
      name: 'Reservations',
      icon: 'fas fa-calendar-check',
      items: [
        'New Reservation',
        'Booking Calendar',
        'Room Allocation',
        'Rate Management',
        'Group Bookings'
      ]
    },
    {
      name: 'Front Office',
      icon: 'fas fa-concierge-bell',
      items: [
        'Check-in',
        'Check-out',
        'Guest Services',
        'Room Assignment',
        'Folio Management'
      ]
    },
    {
      name: 'Expenses',
      icon: 'fas fa-money-bill-wave',
      items: [
        'Expenses Summary',
        'Add Expenses',
        'House Expenses',
        'OpenIE Expenses',
        'Start Account'
      ]
    },
    {
      name: 'Reports',
      icon: 'fas fa-chart-bar',
      items: [
        'Reports Summary',
        'In House',
        'Last',
        'Sales',
        'Arrivals',
        'Departures'
      ]
    },
    {
      name: 'Tasks',
      icon: 'fas fa-tasks',
      items: [
        'Tasks Summary',
        'opens',
        'closed'
      ]
    },
    {
      name: 'Logout',
      icon: 'fas fa-sign-out-alt',
      items: []
    }
  ];

  const handleMenuClick = (menuName) => {
    setActiveMenu(menuName);
    setIsMobileMenuOpen(false);
    
    if (onNavigate) {
      onNavigate(menuName);
    }

    if (menuName === 'Logout') {
      console.log('Logging out...');
      // Add logout logic here
    }
  };

  const handleDropdownItemClick = (parentMenu, itemName) => {
    setActiveMenu(itemName);
    setIsMobileMenuOpen(false);
    
    if (onNavigate) {
      onNavigate(itemName);
    }
    console.log(`Navigating to: ${itemName}`);
  };

  const styles = `
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    }

    .top-nav {
      background: linear-gradient(135deg, #2c3e50, #34495e);
      color: white;
      padding: 0 20px;
      box-shadow: 0 2px 15px rgba(0, 0, 0, 0.1);
      position: sticky;
      top: 0;
      z-index: 1000;
    }

    .nav-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      max-width: 1400px;
      margin: 0 auto;
      height: 70px;
    }

    .nav-logo {
      display: flex;
      align-items: center;
      font-size: 24px;
      font-weight: 700;
      color: white;
      text-decoration: none;
    }

    .nav-logo i {
      margin-right: 10px;
      font-size: 28px;
      color: #3498db;
    }

    .nav-menu {
      display: flex;
      list-style: none;
      height: 100%;
      margin: 0;
      padding: 0;
    }

    .nav-item {
      position: relative;
      height: 100%;
    }

    .nav-link {
      display: flex;
      align-items: center;
      color: white;
      text-decoration: none;
      padding: 0 20px;
      height: 100%;
      font-weight: 500;
      transition: all 0.3s ease;
      cursor: pointer;
      border-bottom: 3px solid transparent;
    }

    .nav-link:hover {
      background-color: rgba(255, 255, 255, 0.1);
      border-bottom-color: #3498db;
    }

    .nav-link.active {
      background-color: rgba(52, 152, 219, 0.2);
      border-bottom-color: #3498db;
    }

    .nav-link i {
      margin-right: 8px;
      font-size: 16px;
    }

    .nav-dropdown {
      position: absolute;
      top: 100%;
      left: 0;
      background-color: white;
      min-width: 250px;
      max-height: 400px;
      overflow-y: auto;
      box-shadow: 0 5px 25px rgba(0, 0, 0, 0.15);
      border-radius: 0 0 8px 8px;
      opacity: 0;
      visibility: hidden;
      transform: translateY(-10px);
      transition: all 0.3s ease;
      z-index: 1000;
    }

    .nav-item:hover .nav-dropdown {
      opacity: 1;
      visibility: visible;
      transform: translateY(0);
    }

    .dropdown-section {
      padding: 15px 0;
    }

    .dropdown-header {
      padding: 8px 20px;
      font-weight: 600;
      color: #2c3e50;
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      background-color: #f8f9fa;
    }

    .dropdown-item {
      padding: 10px 20px;
      border-bottom: 1px solid #f8f9fa;
      transition: background-color 0.2s;
    }

    .dropdown-item:last-child {
      border-bottom: none;
    }

    .dropdown-item:hover {
      background-color: #f8f9fa;
    }

    .dropdown-link {
      color: #555;
      text-decoration: none;
      display: block;
      transition: color 0.2s;
      cursor: pointer;
      font-size: 14px;
    }

    .dropdown-link:hover {
      color: #3498db;
    }

    .nav-user {
      display: flex;
      align-items: center;
    }

    .user-avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: linear-gradient(135deg, #3498db, #2980b9);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-left: 15px;
      cursor: pointer;
    }

    .user-avatar i {
      font-size: 18px;
      color: white;
    }

    .mobile-toggle {
      display: none;
      font-size: 24px;
      cursor: pointer;
    }

    @media (max-width: 992px) {
      .mobile-toggle {
        display: block;
      }

      .nav-menu {
        position: fixed;
        top: 70px;
        left: 0;
        width: 100%;
        background: linear-gradient(135deg, #2c3e50, #34495e);
        flex-direction: column;
        height: auto;
        transform: translateY(-100%);
        opacity: 0;
        visibility: hidden;
        transition: all 0.3s ease;
        z-index: 999;
      }

      .nav-menu.active {
        transform: translateY(0);
        opacity: 1;
        visibility: visible;
      }

      .nav-item {
        width: 100%;
        height: auto;
      }

      .nav-link {
        padding: 15px 20px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .nav-dropdown {
        position: static;
        opacity: 1;
        visibility: visible;
        transform: none;
        box-shadow: none;
        background-color: rgba(0, 0, 0, 0.2);
        display: none;
      }

      .nav-item:hover .nav-dropdown {
        display: block;
      }

      .dropdown-header {
        background-color: rgba(0, 0, 0, 0.3);
        color: #ecf0f1;
      }

      .dropdown-item {
        padding-left: 40px;
      }

      .dropdown-link {
        color: #ecf0f1;
      }
    }
  `;

  return (
    <>
      <style>{styles}</style>
      <nav className="top-nav">
        <div className="nav-container">
          <div className="nav-logo">
            <i className="fas fa-hotel"></i>
            <span>HotelManager</span>
          </div>

          <div 
            className="mobile-toggle" 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            <i className="fas fa-bars"></i>
          </div>

          <ul className={`nav-menu ${isMobileMenuOpen ? 'active' : ''}`}>
            {menuData.map((menuItem, index) => (
              <li key={index} className="nav-item">
                <div 
                  className={`nav-link ${activeMenu === menuItem.name ? 'active' : ''}`}
                  onClick={() => handleMenuClick(menuItem.name)}
                >
                  <i className={menuItem.icon}></i>
                  {menuItem.name}
                </div>
                
                {menuItem.items.length > 0 && (
                  <div className="nav-dropdown">
                    <div className="dropdown-section">
                      <div className="dropdown-header">
                        {menuItem.name}
                      </div>
                      {menuItem.items.map((item, itemIndex) => (
                        <div key={itemIndex} className="dropdown-item">
                          <div 
                            className="dropdown-link"
                            onClick={() => handleDropdownItemClick(menuItem.name, item)}
                          >
                            {item}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="nav-user">
            <div className="user-avatar">
              <i className="fas fa-user"></i>
            </div>
          </div>
        </div>
      </nav>
    </>
  );
};

export default TopNav;