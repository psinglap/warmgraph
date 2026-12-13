import { redirect } from "next/navigation";

/** The market map now lives in the left menu (Market section) and is built by the Live run. */
export default function MapPage() {
  redirect("/run");
}
