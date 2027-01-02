export const supportEmail='support@trakytv.com';

export async function openSupportEmail(openURL,onUnavailable){
 try{
  await openURL(`mailto:${supportEmail}`);
  return true;
 }catch{
  onUnavailable(supportEmail);
  return false;
 }
}
