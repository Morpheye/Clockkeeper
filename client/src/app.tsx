import NavBar from "./components/Navbar";
import { Route, Routes } from "react-router-dom";
import { Home } from "./pages/home";
import About from "./pages/about";
import Login from "./pages/login";
import Signup from "./pages/signup";
import GuestOnly from "./auth/GuestOnly";
import Account from "./pages/account";
import LoggedInOnly from "./auth/LoggedInOnly";

function App() {
  return (
    <>
      <NavBar />
      <div className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
          <Route path="/account" element={<LoggedInOnly><Account /></LoggedInOnly>} />
        </Routes>
      </div>
    </>
  );
}

export default App;