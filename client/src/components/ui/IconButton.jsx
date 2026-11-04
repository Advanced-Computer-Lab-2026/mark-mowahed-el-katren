export default function IconButton({ icon: Icon, label, type = "button", size = 18, className = "", ...props }) {
    return (
        <button {...props} className={`ui-icon-button ${className}`.trim()} type={type} aria-label={label} title={label}>
            <Icon size={size} aria-hidden="true" />
        </button>
    );
}
