/** Public demo deployment (DEMO_MODE=1): anyone can be admin, so the data resets nightly and uploads are off. */
export const isPublicDemo = () => process.env.DEMO_MODE === '1';
