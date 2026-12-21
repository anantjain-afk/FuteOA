import './style.css';
export const metadata = {title:'Project Change Desk'};
export default function Layout({children}) {
  return <html lang="en"><body><header><div>Project Change Desk</div></header><main>{children}</main></body></html>;
}
