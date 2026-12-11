import { Link } from "react-router-dom";
import { Icon } from "./ScreenUI";

export function ProLink({ to, title, description, end }) {
  return <Link className="pro-app-row" to={to}><span><strong>{title}</strong>{description && <small>{description}</small>}</span>{end || <Icon name="arrow" />}</Link>;
}

export function ProTitle({ title, children }) {
  return <header className="pro-app-title"><h1>{title}</h1>{children}</header>;
}
