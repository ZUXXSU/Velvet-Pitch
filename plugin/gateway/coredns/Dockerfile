FROM coredns/coredns:1.12.4
COPY Corefile /etc/coredns/Corefile
ENTRYPOINT ["/coredns", "-conf", "/etc/coredns/Corefile"]
