import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Learn from "./pages/Learn";
import LevelDetail from "./pages/LevelDetail";
import Badges from "./pages/Badges";
import Videos from "./pages/Videos";
import Admin from "./pages/Admin";
import Teacher from "./pages/Teacher";
import Materi from "./pages/Materi";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/learn" component={Learn} />
      <Route path="/learn/:id" component={LevelDetail} />
      <Route path="/badges" component={Badges} />
      <Route path="/videos" component={Videos} />
      <Route path="/admin" component={Admin} />
      <Route path="/teacher" component={Teacher} />
      <Route path="/materi" component={Materi} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
