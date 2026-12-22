using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace Tripper {
    // A single, explicit POST. No redirects, no automatic retries, no contact details in URLs.
    internal static class Report {
        internal const string Endpoint="https://docs.google.com/forms/d/e/1FAIpQLSc4tjuBjtWJbI-nCVI9LOK0UZ9FFs91m72VPgPtxkXu4mQ-YQ/formResponse";
        const string Receipt="Your tripper plugin manager report was received.";
        internal static FormUrlEncodedContent Form(bool consent,string issue,string expected,string repeat,string system,string email){
            if(!consent || string.IsNullOrWhiteSpace(issue) || issue.Length>3000 || expected.Length>1500 ||
               system.Length>512 || email.Length>254 || email.Contains("\r") || email.Contains("\n"))return null;
            string choice;
            switch(repeat){
                case "":choice="";break;
                case "yes":choice="네 / Yes";break;
                case "no":choice="아니요 / No";break;
                case "sometimes":choice="가끔 / Sometimes";break;
                default:return null;
            }
            var data=new Dictionary<string,string>{{"entry.19515558",issue}};
            if(expected.Length>0)data.Add("entry.2063800515",expected);
            if(choice.Length>0)data.Add("entry.314466843",choice);
            if(system.Length>0)data.Add("entry.1883770094",system);
            if(email.Length>0)data.Add("entry.1689777247",email);
            return new FormUrlEncodedContent(data);
        }
        internal static async Task<bool> Submit(HttpClient client,FormUrlEncodedContent form,CancellationToken stop){
            if(form==null)return false;
            using(var deadline=CancellationTokenSource.CreateLinkedTokenSource(stop)){
                deadline.CancelAfter(TimeSpan.FromSeconds(20));
                try{
                    using(var response=await client.PostAsync(Endpoint,form,deadline.Token).ConfigureAwait(false)){
                        if((int)response.StatusCode!=200)return false;
                        string page=await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                        return page.Contains(Receipt) && page.IndexOf("<form ",StringComparison.OrdinalIgnoreCase)<0;
                    }
                }catch(Exception){return false;}
            }
        }
    }
}
