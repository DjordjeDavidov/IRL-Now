import nextVitals from "eslint-config-next/core-web-vitals";

const config = [{ ignores: ["generated/**"] }, ...nextVitals];

export default config;
