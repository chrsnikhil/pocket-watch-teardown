import { SiteFooter, SiteHeader } from "@/modules/ui/SiteFrame";
import { NoPage } from "@/modules/ui/NoPage";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <NoPage />
      </main>
      <SiteFooter />
    </>
  );
}
