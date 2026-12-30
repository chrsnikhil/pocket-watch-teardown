import { demo } from "@/modules/session/demo";
import styles from "@/modules/session/SignIn.module.css";
import { StaffSignIn } from "@/modules/session/StaffSignIn";

export default function SignInPage() {
  return (
    <main id="main" className={styles.page}>
      <h1>Sign in</h1>
      <StaffSignIn />
      {demo() && (
        <form method="post" action="/auth/demo" className={styles.demo}>
          <h2>Preview on this computer</h2>
          <p className="muted">
            Made-up organisers for trying the desk. This part never appears on the live site.
          </p>
          <button className="button" name="who" value="admin">
            Open as an admin
          </button>
          <button className="button" name="who" value="mentor">
            Open as a mentor
          </button>
          <button className="button" name="who" value="judge">
            Open as a judge
          </button>
        </form>
      )}
    </main>
  );
}
