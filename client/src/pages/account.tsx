import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import type { User } from "../types/User";

export function Account() {
  const { user, updateName, changePassword, logout } = useAuth();

  // update name
  const [ name, setName ] = useState((user as User).name);
  const [ nameInfo, setNameInfo ] = useState<string | null>(null);
  const [submittingName, setSubmittingName] = useState(false);
  const canSubmitName = !submittingName;

  // update password
  const [ currPass, setCurrPass ] = useState("");
  const [ newPass, setNewPass ] = useState("");
  const [ passwordInfo, setPasswordInfo ] = useState<string | null>(null);
  const [submittingPass, setSubmittingPass] = useState(false);
  const canSubmitPass = !submittingPass;

  async function handleSubmitName(e: FormEvent) {
    e.preventDefault(); // stop the browser's full-page form submit
    if (!canSubmitName) return;
    setSubmittingName(true);
    setNameInfo(null);
    const err = await updateName(name);
    if (err) setNameInfo(err);
    else setNameInfo("Name updated!");
    setSubmittingName(false);
  }

  async function handleUpdatePassword(e: FormEvent) {
    e.preventDefault(); // stop the browser's full-page form submit
    if (!canSubmitName) return;
    setSubmittingPass(true);
    setPasswordInfo(null);
    const err = await changePassword(currPass, newPass);
    if (err) setPasswordInfo(err);
    else setPasswordInfo("Password changed!");
    setSubmittingPass(false);
  }

  async function handleLogout(e: FormEvent) {
    e.preventDefault();
    if (!canSubmitName || !canSubmitPass) return;
    await logout();
  }

  return (
    <>
      <form className="accountForm" onSubmit={handleSubmitName}>
        <h2>Update Name</h2>
        <input
          value={name}
          onChange={(n) => setName(n.target.value)}
          placeholder="Display Name"
          autoComplete="name"
        />

        {nameInfo && <p role="alert" className="formError">{nameInfo}</p>}

        <button type="submit" disabled={!canSubmitName}>
          {submittingName ? "Updating..." : "Update"}
        </button>
      </form>
      <form className="accountForm" onSubmit={handleUpdatePassword}>
        <h2>Change Password</h2>
        <input
          value={currPass}
          type="password"
          onChange={(n) => setCurrPass(n.target.value)}
          placeholder="Current Password"
          autoComplete="current-password"
        />
        <input
          value={newPass}
          type="password"
          onChange={(n) => setNewPass(n.target.value)}
          placeholder="New Password"
          autoComplete="new-password"
        />

        {passwordInfo && <p role="alert" className="formError">{passwordInfo}</p>}

        <button type="submit" disabled={!canSubmitPass}>
          {submittingPass ? "Updating..." : "Update"}
        </button>
      </form>
      <form className="accountForm" onSubmit={handleLogout}>
        <h2>Log Out</h2>

        <button type="submit">
          Log Out
        </button>
      </form>
    </>
  )
}

export default Account;