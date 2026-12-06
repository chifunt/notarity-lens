import { Navigate, Route, Routes } from "react-router-dom";
import { AppointmentScreen } from "@/screens/AppointmentScreen";
import { CountryScreen } from "@/screens/CountryScreen";
import { DoneScreen } from "@/screens/DoneScreen";
import { NotarisationScreen } from "@/screens/NotarisationScreen";
import { ReviewScreen } from "@/screens/ReviewScreen";
import { StartScreen } from "@/screens/StartScreen";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<StartScreen />} />
      <Route path="/country" element={<CountryScreen />} />
      <Route path="/notarisation" element={<NotarisationScreen />} />
      <Route path="/appointment" element={<AppointmentScreen />} />
      <Route path="/review" element={<ReviewScreen />} />
      <Route path="/done" element={<DoneScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
