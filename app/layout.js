import './globals.css';

export const metadata = {
  title: 'American and Christian holidays',
  description: 'Discover American and Christian holidays and the traditions that make them special.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
