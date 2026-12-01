import styles from './NavBar.module.css'
import logo from '../../assets/logo.png'
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

function getLinks(user: boolean) {
    if (!user) return [
        { to: "/", label: "Home" },
        { to: "/about", label: "About" },
        { to: "/login", label: "Log In"},
        { to: "/signup", label: "Sign Up"}
    ];

    return [
        { to: "/", label: "Home" },
        { to: "/about", label: "About" },
        { to: "/account", label: "Account"}
    ]
}

export default function NavBar() {
    const { user, logout } = useAuth();
    const [open, setOpen] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (!contentRef.current?.contains(e.target as Node)) setOpen(false)
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };

        document.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("keydown", onKey);

        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);


    return (
        <div className={styles.nav}>
            <div className={styles.content} ref={contentRef}>
                <a href="/" className={styles.logo}>
                    <img src={logo} width={50}/>
                    Clockkeeper
                </a>

                <button
                    type="button"
                    className={styles.menuButton}
                    aria-expanded={open}
                    aria-controls="nav-links"
                    aria-label={open ? "Close menu" : "Open menu"}
                    onClick={() => setOpen((o) => !o)}
                >
                    {open ? "✕" : "☰"}
                </button>

                <ul
                    id="nav-links"
                    className={`${styles.links} ${open ? styles.linksOpen : ""}`}
                >
                    {getLinks(!!user).map((link) => (
                    <li key={link.to}>
                        <Link
                            className={styles.link}
                            to={link.to}
                            onClick={() => setOpen(false)}
                        >
                        {link.label}
                        </Link>
                    </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}