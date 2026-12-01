import styles from "./AddButton.module.css";

export type AddButtonProps = {
    clickFunction: () => void;
}

export default function AddButton({clickFunction}: AddButtonProps) {
    return (
        <button
            className={styles.addButton}
            onClick={clickFunction}
        >
            +
        </button>
    );
}