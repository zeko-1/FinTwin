export function downloadCompanyJson(json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = "fintwin-company-data.json";
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Allow the browser to consume the URL after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
