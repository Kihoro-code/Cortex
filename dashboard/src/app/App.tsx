import { RouterProvider } from "react-router";
import { router } from "./routes";
import { CortexProvider } from "./socket";
import { Toaster } from "./components/ui/sonner";

export default function App() {
  return (
    <CortexProvider>
      <RouterProvider router={router} />
      <Toaster position="bottom-right" theme="dark" richColors />
    </CortexProvider>
  );
}
