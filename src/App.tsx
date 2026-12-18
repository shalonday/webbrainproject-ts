import { CssBaseline } from "@mui/material";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { SkillTreesContextProvider } from "./contexts/SkillTreesContext";
import Edit from "./pages/edit/Edit";
import Login from "./pages/login/Login";
import ForgotPassword from "./pages/password-reset/ForgotPassword";
import ResetPassword from "./pages/password-reset/ResetPassword";
import Search from "./pages/search/Search";
import SignUp from "./pages/signup/SignUp";
import { SkillTestRoute } from "./pages/skill-test/SkillTestRoute";

const queryClient = new QueryClient();

/**
 *
 */
function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SkillTreesContextProvider>
        <CssBaseline />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Search />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/edit" element={<Edit />} />
            <Route path="/paths/:startId/:endId" element={<Search />} />
            <Route path="/skill-test/:nodeId" element={<SkillTestRoute />} />
          </Routes>
        </BrowserRouter>
      </SkillTreesContextProvider>
    </QueryClientProvider>
  );
}

export default App;
