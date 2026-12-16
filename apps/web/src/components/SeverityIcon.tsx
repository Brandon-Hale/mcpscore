import ErrorOutlined from "@mui/icons-material/ErrorOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import WarningAmber from "@mui/icons-material/WarningAmber";
import type { Severity } from "@/lib/grade";

export function SeverityIcon({ severity }: { severity: Severity }) {
  switch (severity) {
    case "error":
      return <ErrorOutlined fontSize="small" color="error" titleAccess="Error" />;
    case "warn":
      return <WarningAmber fontSize="small" color="warning" titleAccess="Warning" />;
    case "info":
      return <InfoOutlined fontSize="small" color="info" titleAccess="Info" />;
  }
}
