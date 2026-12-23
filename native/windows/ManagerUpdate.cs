using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;

namespace Tripper {
    // The signed record has a fixed field order and contains no executable commands or paths.
    internal sealed class ManagerUpdate {
        internal const string CurrentVersion = "0.2.1";
        internal const int CurrentBuild = 27;
        internal const string Feed = "https://raw.githubusercontent.com/arcadiatripper/tripper-plugin-manager/main/manager-update.json";
        internal const string PublicKey = "BDYSs2BgVueXgtSQdHUYxNue/uimDUMXLnbue1WU8PlYErzHncb1fchnpNEt51+HgeHgniuOuNuuqh1GFresHz8=";
        internal const string AppName = "tripper plugin manager.exe";
        internal readonly string Number, Hash;
        internal readonly int Build;
        internal readonly long Bytes;
        internal bool Available { get { return Build>CurrentBuild; } }
        internal string FileName { get { return "tripper-plugin-manager-"+Number+"-Windows-x64.exe"; } }
        internal Uri Source { get { return new Uri("https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v"+Number+"/"+FileName); } }
        private ManagerUpdate(string number,int build,long bytes,string hash){
            Number=number;Build=build;Bytes=bytes;Hash=hash;
        }
        [DataContract]
        sealed class Envelope {
            [DataMember(Name="release")] public string Release {get;set;}
            [DataMember(Name="signature")] public string Signature {get;set;}
        }
        static bool Valid(byte[] key,byte[] data,byte[] signature){
            if(key.Length!=65 || key[0]!=4 || signature.Length!=64)return false;
#if NET8_0_OR_GREATER
            var x=new byte[32];var y=new byte[32];
            Buffer.BlockCopy(key,1,x,0,32);Buffer.BlockCopy(key,33,y,0,32);
            using(var ec=ECDsa.Create(new ECParameters{Curve=ECCurve.NamedCurves.nistP256,Q=new ECPoint{X=x,Y=y}}))
                return ec.VerifyData(data,signature,HashAlgorithmName.SHA256,DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
#else
            // BCRYPT_ECDSA_PUBLIC_P256_MAGIC, 32-byte coordinates, then big-endian X and Y.
            var blob=new byte[72];
            Buffer.BlockCopy(new byte[]{0x45,0x43,0x53,0x31,32,0,0,0},0,blob,0,8);
            Buffer.BlockCopy(key,1,blob,8,64);
            using(var publicKey=CngKey.Import(blob,CngKeyBlobFormat.EccPublicBlob))
            using(var ec=new ECDsaCng(publicKey){HashAlgorithm=CngAlgorithm.Sha256})
                return ec.VerifyData(data,signature);
#endif
        }
        internal static ManagerUpdate Verified(string text,string key=PublicKey,bool checking=false){
            try{
                if(text==null || Encoding.UTF8.GetByteCount(text)>2048)return null;
                Envelope value;
                using(var stream=new MemoryStream(Encoding.UTF8.GetBytes(text)))
                    value=(Envelope)new DataContractJsonSerializer(typeof(Envelope)).ReadObject(stream);
                if(value==null || value.Release==null || value.Signature==null ||
                    !Valid(Convert.FromBase64String(key),Encoding.UTF8.GetBytes(value.Release),Convert.FromBase64String(value.Signature)))return null;
                var f=value.Release.Split('|');
                if(f.Length!=7 || f[0]!="tripper-manager-v1" ||
                    !Regex.IsMatch(f[1],@"\A(0|[1-9][0-9]{0,3})(\.(0|[1-9][0-9]{0,3})){2}\z") ||
                    !Regex.IsMatch(f[2],@"\A[1-9][0-9]{0,4}\z") || !int.TryParse(f[2],out int build) ||
                    build>65534)return null;
                // A manual install can precede publication of the signed announcement.
                // Only a status check may read an earlier record. It cannot authorize a download.
                int order=new Version(f[1]).CompareTo(new Version(CurrentVersion));
                if(build<CurrentBuild ? !checking || order>0 : build==CurrentBuild ? order!=0 : order<0)return null;
                for(int i=3;i<7;i+=2){
                    if(!Regex.IsMatch(f[i],@"\A[1-9][0-9]{0,7}\z") || int.Parse(f[i])>33554432 ||
                       !Regex.IsMatch(f[i+1],@"\A[0-9a-f]{64}\z"))return null;
                }
                return new ManagerUpdate(f[1],build,long.Parse(f[5]),f[6]);
            }catch(Exception){return null;}
        }
    }
}
