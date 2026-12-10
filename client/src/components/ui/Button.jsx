import { LoaderCircle } from "lucide-react";

const VARIANT_CLASSES = {
    secondary: "",
    primary: "btn-primary",
    outline: "btn-outline-primary",
    tertiary: "btn-tertiary",
    danger: "btn-danger",
    "outline-danger": "btn-outline-danger",
    success: "btn-success",
};

export default function Button({ variant = "secondary", loading = false, icon: Icon, type = "button", disabled = false, className = "", children, ...props }) {
    const classes = ["btn", VARIANT_CLASSES[variant], className].filter(Boolean).join(" ");

    return (
        <button {...props} className={classes} type={type} disabled={disabled || loading} aria-busy={loading || undefined}>
            {loading
                ? <LoaderCircle className="btn-spinner" size={16} aria-hidden="true" />
                : Icon && <Icon size={16} aria-hidden="true" />}
            {children}
        </button>
    );
}
